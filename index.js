/**
 * Host half: dsh-pet model badge.
 *
 * - proxies dsh-pet's config API so the badge can switch models
 * - probes the configured route through the harness LLM service
 * - toggles the pet's visibility
 * - meters the LLM calls the pet makes (sessionId "dsh-pet") and prices them
 */
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const inject = ['webServer', 'llm'];

const ROUTE = '/pet-model';
const PET = '/dsh-pet-7340';
const PET_SESSION_ID = 'dsh-pet';
const PROBE_TTL_MS = 30_000;
const PROBE_TIMEOUT_MS = 8_000;

/** CNY per 1M tokens, DeepSeek V4.1 Flash off-peak list price. */
const PRICES = {
  cacheHitInput: 0.02,
  cacheMissInput: 1,
  output: 4,
  peakMultiplier: 2,
  peakStartMinute: 8 * 60 + 30,
  peakEndMinute: 24 * 60 + 30,
};

const HOME = process.env.DSH_HOME || join(homedir(), '.dsh');
const STATE_DIR = join(HOME, 'pet-model-badge');
const SPEND_FILE = join(STATE_DIR, 'spend.json');
const PREFS_FILE = join(STATE_DIR, 'prefs.json');

function stripJsonc(text) {
  let out = '';
  let i = 0;
  let inString = false;
  let inLine = false;
  let inBlock = false;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    if (inLine) {
      if (c === '\n') {
        inLine = false;
        out += c;
      }
      i += 1;
      continue;
    }
    if (inBlock) {
      if (c === '*' && d === '/') {
        inBlock = false;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    if (inString) {
      out += c;
      if (c === '\\') {
        out += d ?? '';
        i += 2;
        continue;
      }
      if (c === '"') inString = false;
      i += 1;
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
      i += 1;
      continue;
    }
    if (c === '/' && d === '/') {
      inLine = true;
      i += 2;
      continue;
    }
    if (c === '/' && d === '*') {
      inBlock = true;
      i += 2;
      continue;
    }
    out += c;
    i += 1;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isPeak(date = new Date()) {
  const minute = date.getHours() * 60 + date.getMinutes();
  const { peakStartMinute, peakEndMinute } = PRICES;
  if (peakEndMinute > 24 * 60) return minute >= peakStartMinute;
  return minute >= peakStartMinute && minute < peakEndMinute;
}

function priceUsage(usage, at = new Date()) {
  const hit = Number(usage.cacheReadTokens ?? 0);
  const input = Number(usage.inputTokens ?? 0);
  const output = Number(usage.outputTokens ?? 0);
  const miss = Math.max(0, input - hit);
  const base =
    (hit * PRICES.cacheHitInput + miss * PRICES.cacheMissInput + output * PRICES.output) / 1_000_000;
  const cost = base * (isPeak(at) ? PRICES.peakMultiplier : 1);
  return { hit, miss, output, cost, peak: isPeak(at) };
}

function emptyBucket() {
  return { calls: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, cost: 0 };
}

function addTo(bucket, priced, usage) {
  bucket.calls += 1;
  bucket.inputTokens += Number(usage.inputTokens ?? 0);
  bucket.cacheReadTokens += Number(usage.cacheReadTokens ?? 0);
  bucket.outputTokens += Number(usage.outputTokens ?? 0);
  bucket.cost += priced.cost;
}

async function petFetch(ctx, path, init) {
  const origin = ctx.webServer.getOrigin();
  const res = await fetch(origin + PET + path, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`pet ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

function isLocalProvider(provider) {
  return Boolean(provider) && !String(provider).startsWith('deepseek');
}

function shortName(model) {
  const raw = String(model ?? '');
  if (!raw) return '';
  const base = raw.split(/[\\/]/).pop() ?? raw;
  return base.replace(/\.gguf$/i, '');
}

async function probeRoute(ctx, provider, model) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const stream = ctx.llm.stream({
      provider,
      model,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'ping' }] }],
      maxTokens: 1,
      signal: controller.signal,
      sessionId: 'pet-model-badge-probe',
    });
    for await (const chunk of stream) {
      if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'error') {
        throw new Error(chunk.reason.failure?.message ?? 'route failed');
      }
    }
    return { ok: true, ms: Date.now() - started };
  } catch (error) {
    return { ok: false, ms: Date.now() - started, error: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}

export function apply(ctx) {
  const probeCache = new Map();

  // ---------- persisted spend ----------
  let spend = null;
  let spendDirty = false;
  let flushTimer = null;

  const loadSpend = async () => {
    if (spend) return spend;
    try {
      const raw = await readFile(SPEND_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      spend = {
        total: { ...emptyBucket(), ...(parsed.total ?? {}) },
        days: parsed.days ?? {},
      };
    } catch {
      spend = { total: emptyBucket(), days: {} };
    }
    return spend;
  };

  const flushSpend = async () => {
    if (!spend || !spendDirty) return;
    spendDirty = false;
    try {
      await mkdir(STATE_DIR, { recursive: true });
      const tmp = `${SPEND_FILE}.tmp`;
      await writeFile(tmp, JSON.stringify(spend, null, 2), 'utf8');
      await rename(tmp, SPEND_FILE);
    } catch (error) {
      ctx.logger?.warn?.(`[pet-model-badge] spend flush failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const recordUsage = async (usage) => {
    const data = await loadSpend();
    const at = new Date();
    const priced = priceUsage(usage, at);
    const key = dayKey(at);
    addTo(data.total, priced, usage);
    data.days[key] = data.days[key] ?? emptyBucket();
    addTo(data.days[key], priced, usage);
    // keep 60 days
    const keys = Object.keys(data.days).sort();
    while (keys.length > 60) delete data.days[keys.shift()];
    spendDirty = true;
    if (!flushTimer) {
      flushTimer = setTimeout(() => {
        flushTimer = null;
        flushSpend().catch(() => {});
      }, 5000);
    }
  };

  // ---------- pet call metering ----------
  ctx.on('llm/stream', async function* meterPetCalls(options, next) {
    const stream = next();
    if (String(options?.sessionId ?? '') !== PET_SESSION_ID) {
      for await (const chunk of stream) yield chunk;
      return;
    }
    let usage = null;
    for await (const chunk of stream) {
      if (chunk && chunk.type === 'usage' && chunk.usage) usage = chunk.usage;
      yield chunk;
    }
    if (usage) recordUsage(usage).catch(() => {});
  });

  const spendSnapshot = async () => {
    const data = await loadSpend();
    const today = data.days[dayKey()] ?? emptyBucket();
    return {
      currency: 'CNY',
      today,
      total: data.total,
      prices: PRICES,
      peak: isPeak(),
    };
  };

  // ---------- pet prefs (visibility memory) ----------
  let prefs = null;
  const loadPrefs = async () => {
    if (prefs) return prefs;
    try {
      prefs = JSON.parse(await readFile(PREFS_FILE, 'utf8'));
    } catch {
      prefs = {};
    }
    return prefs;
  };
  const savePrefs = async () => {
    try {
      await mkdir(STATE_DIR, { recursive: true });
      await writeFile(PREFS_FILE, JSON.stringify(prefs ?? {}, null, 2), 'utf8');
    } catch {
      /* best effort */
    }
  };

  // ---------- state ----------
  const probeCached = async (provider, model) => {
    const key = `${provider}\u0000${model}`;
    const hit = probeCache.get(key);
    if (hit && Date.now() - hit.at < PROBE_TTL_MS) return { ...hit.value, cached: true };
    const value = await probeRoute(ctx, provider, model);
    probeCache.set(key, { at: Date.now(), value });
    return { ...value, cached: false };
  };

  const currentState = async () => {
    const [config, models, meta, spendData, petState] = await Promise.all([
      petFetch(ctx, '/config'),
      petFetch(ctx, '/models'),
      petFetch(ctx, '/config/meta'),
      spendSnapshot(),
      petFetch(ctx, '/state').catch(() => null),
    ]);
    const balanceSection = petState?.sections?.balance?.data;
    const wallets = balanceSection?.data?.wallets ?? [];
    const cny = wallets.find((w) => w?.currency === 'CNY') ?? wallets[0] ?? null;
    const balance = {
      total: cny ? Number(cny.total) : null,
      currency: cny?.currency ?? 'CNY',
      tier: balanceSection?.data?.tier ?? null,
      ok: Boolean(balanceSection?.ok),
      at: petState?.sections?.balance?.counter ?? null,
    };
    const main = config?.main ?? {};
    const whisper = main.whisperModel ?? { provider: '', model: '' };
    const chat = main.chatModel ?? { provider: '', model: '' };
    const pet0 = main.pets?.[0] ?? {};
    const display = pet0.display ?? 'both';
    const flags = {
      whisper: pet0.whisperEnabled !== false,
      workStatus: pet0.workStatusEnabled !== false,
      balance: pet0.balanceEnabled !== false,
    };

    const describeOne = async (slot) => {
      const provider = slot.provider ?? '';
      const model = slot.model ?? '';
      const base = { provider, model, label: shortName(model), local: isLocalProvider(provider) };
      if (!provider || !model) return { ...base, status: 'follow' };
      if (!base.local) return { ...base, status: 'cloud' };
      const probe = await probeCached(provider, model);
      return { ...base, status: probe.ok ? 'online' : 'offline', probe };
    };

    const [whisperStatus, chatStatus] = await Promise.all([describeOne(whisper), describeOne(chat)]);

    return {
      ok: true,
      whisper: { provider: whisper.provider ?? '', model: whisper.model ?? '' },
      chat: { provider: chat.provider ?? '', model: chat.model ?? '' },
      options: models?.providers ?? [],
      userConfig: meta?.user ?? null,
      display,
      visible: display !== 'none',
      deepHidden: display === 'none' && !flags.whisper && !flags.workStatus && !flags.balance,
      flags,
      status: { whisper: whisperStatus, chat: chatStatus },
      spend: spendData,
      balance,
    };
  };

  const applyModel = async (field, provider, model) => {
    const meta = await petFetch(ctx, '/config/meta');
    const file = meta?.user;
    if (!file) throw new Error('pet did not report a user config path');
    let doc = {};
    let raw = null;
    try {
      raw = await readFile(file, 'utf8');
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if (raw !== null && raw.trim() !== '') {
      doc = JSON.parse(stripJsonc(raw));
      if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) {
        throw new Error('user config is not a JSON object');
      }
    }
    doc[field === 'whisper' ? 'whisperModel' : 'chatModel'] = { provider, model };
    await writeFile(file, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
    await petFetch(ctx, '/reload', { method: 'POST' });
    probeCache.clear();
    return currentState();
  };

  const setDisplay = async (wantVisible) => {
    const config = await petFetch(ctx, '/config');
    const main = config?.main ?? {};
    const pets = Array.isArray(main.pets) && main.pets.length ? main.pets : [
      { id: 'main', size: 462, display: 'both', balanceEnabled: true, position: { corner: 'top-right', marginX: 24, marginY: 100 } },
    ];
    const pet = pets[0];
    const saved = await loadPrefs();
    const fallback = saved.lastVisible && saved.lastVisible !== 'none' ? saved.lastVisible : 'both';

    if (wantVisible) {
      const restore = saved.deepHidden ?? null;
      if (restore) {
        pet.display = restore.display && restore.display !== 'none' ? restore.display : fallback;
        if (restore.whisperEnabled !== undefined) pet.whisperEnabled = restore.whisperEnabled;
        if (restore.workStatusEnabled !== undefined) pet.workStatusEnabled = restore.workStatusEnabled;
        if (restore.balanceEnabled !== undefined) pet.balanceEnabled = restore.balanceEnabled;
        delete saved.deepHidden;
        await savePrefs();
      } else if (pet.display === 'none') {
        pet.display = fallback;
      }
    } else {
      const currentDisplay = pet.display ?? 'both';
      if (currentDisplay !== 'none') saved.lastVisible = currentDisplay;
      saved.deepHidden = {
        display: currentDisplay !== 'none' ? currentDisplay : fallback,
        whisperEnabled: pet.whisperEnabled !== false,
        workStatusEnabled: pet.workStatusEnabled !== false,
        balanceEnabled: pet.balanceEnabled !== false,
      };
      pet.display = 'none';
      pet.whisperEnabled = false;
      pet.workStatusEnabled = false;
      pet.balanceEnabled = false;
      await savePrefs();
    }

    const body = JSON.stringify({
      pets,
      chatModel: main.chatModel,
      whisperModel: main.whisperModel,
    });
    const origin = ctx.webServer.getOrigin();
    const res = await fetch(origin + PET + '/config', {
      method: 'PUT',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body,
    });
    if (!res.ok) throw new Error(`pet config PUT -> ${res.status} ${(await res.text()).slice(0, 200)}`);
    await res.json().catch(() => null);
    return currentState();
  };

  const refreshBalance = async () => {
    const before = await petFetch(ctx, '/state').catch(() => null);
    const beforeCounter = before?.sections?.balance?.counter ?? 0;
    await petFetch(ctx, '/balance', { method: 'POST' }).catch(() => null);
    let changed = false;
    for (let i = 0; i < 8; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const now = await petFetch(ctx, '/state').catch(() => null);
      const counter = now?.sections?.balance?.counter ?? 0;
      if (counter && counter !== beforeCounter) {
        changed = true;
        break;
      }
    }
    const state = await currentState();
    return { ...state, balanceRefreshed: changed };
  };

  const send = (res, status, payload) => {
    if (res.writableEnded) return;
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
  };

  const readBody = (req) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > 64 * 1024) {
          reject(new Error('body-too-large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });

  ctx.effect(() =>
    ctx.webServer.register({
      kind: 'prefix',
      path: ROUTE,
      handler: async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const rest = url.pathname.slice(ROUTE.length).replace(/\/+$/, '') || '/';
        try {
          if (rest === '/state' && req.method === 'GET') {
            send(res, 200, await currentState());
            return;
          }
          if (rest === '/set' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req)) || '{}');
            const field = body.field === 'chat' ? 'chat' : body.field === 'whisper' ? 'whisper' : null;
            if (!field) {
              send(res, 400, { ok: false, reason: 'field must be chat or whisper' });
              return;
            }
            const provider = typeof body.provider === 'string' ? body.provider : '';
            const model = typeof body.model === 'string' ? body.model : '';
            send(res, 200, await applyModel(field, provider, model));
            return;
          }
          if (rest === '/display' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req)) || '{}');
            send(res, 200, await setDisplay(body.visible !== false));
            return;
          }
          if (rest === '/balance' && req.method === 'POST') {
            send(res, 200, await refreshBalance());
            return;
          }
          send(res, 404, { ok: false, reason: 'not-found' });
        } catch (error) {
          ctx.logger?.warn?.(`[pet-model-badge] ${error instanceof Error ? error.message : String(error)}`);
          send(res, 502, { ok: false, reason: 'unavailable', message: error instanceof Error ? error.message : String(error) });
        }
      },
    }),
  );
}
