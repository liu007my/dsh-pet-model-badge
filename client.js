window.__ModuleLoader__.load({
  id: 'dsh-pet-model-badge',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;

    const STATE_URL = '/pet-model/state';
    const SET_URL = '/pet-model/set';
    const DISPLAY_URL = '/pet-model/display';
    const BALANCE_URL = '/pet-model/balance';
    const STORAGE_KEY = 'dsh-pet-model-badge:geometry:v1';
    const SNAP_DISTANCE = 36;
    const BAR_THICKNESS = 14;
    const BAR_LENGTH = 56;
    const PILL_WIDTH = 320;
    const PILL_HEIGHT = 56;

    const font = '12px/1.35 ui-sans-serif, system-ui, "Segoe UI", sans-serif';

    const pillStyle = {
      display: 'flex',
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 3,
      width: 'max-content',
      maxWidth: PILL_WIDTH,
      padding: '6px 10px',
      borderRadius: 14,
      border: '1px solid rgba(255,255,255,0.16)',
      background: 'rgba(18,18,22,0.9)',
      color: '#f2f2f5',
      font,
      boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
      cursor: 'grab',
      userSelect: 'none',
      overflow: 'hidden',
      touchAction: 'none',
      boxSizing: 'border-box',
    };

    const barStyle = (dock) => {
      const base = {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: BAR_THICKNESS,
        height: BAR_LENGTH,
        border: '1px solid rgba(255,255,255,0.16)',
        background: 'rgba(18,18,22,0.9)',
        color: '#f2f2f5',
        boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
        cursor: 'grab',
        userSelect: 'none',
        fontSize: 11,
        writingMode: 'vertical-rl',
        touchAction: 'none',
        opacity: 0.62,
        boxSizing: 'border-box',
      };
      if (dock === 'left') return Object.assign({}, base, { borderRadius: '0 10px 10px 0' });
      if (dock === 'right') return Object.assign({}, base, { borderRadius: '10px 0 0 10px' });
      if (dock === 'top') {
        return Object.assign({}, base, {
          writingMode: 'horizontal-tb',
          width: BAR_LENGTH,
          height: BAR_THICKNESS,
          borderRadius: '0 0 10px 10px',
        });
      }
      return Object.assign({}, base, {
        writingMode: 'horizontal-tb',
        width: BAR_LENGTH,
        height: BAR_THICKNESS,
        borderRadius: '10px 10px 0 0',
      });
    };

    const panelStyle = {
      position: 'absolute',
      width: 320,
      maxHeight: '56vh',
      overflowY: 'auto',
      padding: 8,
      borderRadius: 12,
      border: '1px solid rgba(255,255,255,0.14)',
      background: 'rgba(18,18,22,0.97)',
      color: '#f2f2f5',
      boxShadow: '0 18px 48px rgba(0,0,0,0.45)',
      font,
      boxSizing: 'border-box',
      pointerEvents: 'auto',
    };

    const groupTitle = {
      padding: '6px 8px 4px',
      color: 'rgba(255,255,255,0.55)',
      fontSize: 11,
      letterSpacing: 0.4,
    };

    const itemStyle = (active) => ({
      display: 'block',
      width: '100%',
      textAlign: 'left',
      padding: '6px 8px',
      borderRadius: 8,
      border: 'none',
      background: active ? 'rgba(90,150,255,0.22)' : 'transparent',
      color: active ? '#cddcff' : '#e8e8ee',
      font: 'inherit',
      cursor: 'pointer',
    });

    const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

    function shortLabel(id) {
      const raw = String(id || '');
      if (!raw) return '';
      const base = raw.split(/[\\/]/).pop() || raw;
      return base.replace(/\.gguf$/i, '');
    }

    function isLocal(provider) {
      return Boolean(provider) && String(provider).indexOf('deepseek') !== 0;
    }

    function optionLabel(provider, model, options) {
      if (!provider || !model) return '跟随当前对话';
      for (const p of options || []) {
        if (p.id !== provider) continue;
        for (const m of p.models || []) {
          if (m.id === model) return m.name || shortLabel(m.id);
        }
      }
      return shortLabel(model);
    }

    function describe(slot, options) {
      if (!slot || !slot.provider || !slot.model) return '跟随当前对话';
      const prefix = isLocal(slot.provider) ? '本地' : '云端';
      return prefix + ' · ' + optionLabel(slot.provider, slot.model, options);
    }

    function loadGeometry() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } catch (error) {
        /* ignore corrupt storage */
      }
      return { mode: 'dock', dock: 'right', offset: 0.62, x: 0, y: 0 };
    }

    function saveGeometry(geometry) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(geometry));
      } catch (error) {
        /* storage may be unavailable */
      }
    }

    function readViewport() {
      if (typeof window === 'undefined') return { w: 1280, h: 800 };
      return { w: window.innerWidth || 1280, h: window.innerHeight || 800 };
    }

    function useViewport() {
      const [size, setSize] = React.useState(readViewport);
      React.useEffect(() => {
        const onResize = () => setSize(readViewport());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, []);
      return size;
    }

    function snapGeometry(current, width, height, viewport, dragging) {
      const W = viewport.w;
      const H = viewport.h;
      if (!dragging) return current;
      const x = clamp(current.x, 0, W - width);
      const y = clamp(current.y, 0, H - height);
      const edges = [
        ['left', x],
        ['right', W - (x + width)],
        ['top', y],
        ['bottom', H - (y + height)],
      ].sort((a, b) => a[1] - b[1]);
      const [edge, distance] = edges[0];
      if (distance > SNAP_DISTANCE) {
        return { mode: 'float', dock: current.dock, offset: current.offset, x, y };
      }
      if (edge === 'left' || edge === 'right') {
        return { mode: 'dock', dock: edge, offset: clamp((y + height / 2) / H, 0.04, 0.96), x, y };
      }
      return { mode: 'dock', dock: edge, offset: clamp((x + width / 2) / W, 0.04, 0.96), x, y };
    }

    function Badge() {
      const [state, setState] = React.useState(null);
      const [open, setOpen] = React.useState(false);
      const [hover, setHover] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [toggling, setToggling] = React.useState(false);
      const [refreshing, setRefreshing] = React.useState(false);
      const [error, setError] = React.useState('');
      const [geometry, setGeometry] = React.useState(loadGeometry);
      const [dragging, setDragging] = React.useState(false);
      const [pillSize, setPillSize] = React.useState({ w: PILL_WIDTH, h: PILL_HEIGHT });
      const pillRef = React.useRef(null);
      const viewport = useViewport();
      const dragRef = React.useRef(null);
      const geometryRef = React.useRef(geometry);
      geometryRef.current = geometry;

      const load = React.useCallback(async () => {
        try {
          const res = await fetch(STATE_URL, { headers: { accept: 'application/json' } });
          if (!res.ok) throw new Error('http ' + res.status);
          setState(await res.json());
          setError('');
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        }
      }, []);

      React.useEffect(() => {
        load();
        const timer = setInterval(load, 15000);
        return () => clearInterval(timer);
      }, [load]);

      const pick = React.useCallback(async (field, provider, model) => {
        setBusy(true);
        try {
          const res = await fetch(SET_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ field, provider, model }),
          });
          const data = await res.json();
          if (data && data.ok) {
            setState(data);
            setError('');
            setOpen(false);
          } else {
            setError((data && data.message) || (data && data.reason) || '切换失败');
          }
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setBusy(false);
        }
      }, []);

      const togglePet = React.useCallback(async (event) => {
        event.stopPropagation();
        event.preventDefault();
        const visible = !(state && state.visible);
        setToggling(true);
        try {
          const res = await fetch(DISPLAY_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ visible }),
          });
          const data = await res.json();
          if (data && data.ok) setState(data);
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setToggling(false);
        }
      }, [state]);

      const refreshBalance = React.useCallback(async (event) => {
        event.stopPropagation();
        event.preventDefault();
        if (refreshing) return;
        setRefreshing(true);
        try {
          const res = await fetch(BALANCE_URL, { method: 'POST' });
          const data = await res.json();
          if (data && data.ok) {
            setState(data);
            setError('');
          } else {
            setError('余额刷新失败');
          }
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setRefreshing(false);
        }
      }, [refreshing]);

      React.useEffect(() => {
        const el = pillRef.current;
        if (!el) return undefined;
        const measure = () => {
          const rect = el.getBoundingClientRect();
          if (rect.width < 40) return;
          if (rect.width > 0 && rect.height > 0) {
            setPillSize((prev) =>
              Math.abs(prev.w - rect.width) < 1 && Math.abs(prev.h - rect.height) < 1
                ? prev
                : { w: Math.ceil(rect.width), h: Math.ceil(rect.height) },
            );
          }
        };
        measure();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
      }, []);

      const handleMove = React.useCallback((event) => {
        const drag = dragRef.current;
        if (!drag) return;
        if (drag.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
        drag.moved = true;
        setGeometry((current) => ({
          ...current,
          mode: 'float',
          x: event.clientX - drag.offsetX,
          y: event.clientY - drag.offsetY,
        }));
      }, []);

      const handleUp = React.useCallback(
        (event) => {
          const drag = dragRef.current;
          if (!drag) return;
          dragRef.current = null;
          setDragging(false);
          window.removeEventListener('pointermove', handleMove);
          window.removeEventListener('pointerup', handleUp);
          window.removeEventListener('pointercancel', handleUp);
          if (!drag.moved) {
            setOpen((value) => !value);
            load();
            return;
          }
          setGeometry((current) =>
            snapGeometry(current, pillSize.w, pillSize.h, { w: window.innerWidth, h: window.innerHeight }, true),
          );
          setHover(true);
        },
        [handleMove, load],
      );

      React.useEffect(
        () => () => {
          window.removeEventListener('pointermove', handleMove);
          window.removeEventListener('pointerup', handleUp);
          window.removeEventListener('pointercancel', handleUp);
        },
        [handleMove, handleUp],
      );

      const beginDrag = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        const rect = event.currentTarget.getBoundingClientRect();
        dragRef.current = {
          pointerId: event.pointerId,
          offsetX: event.clientX - rect.left,
          offsetY: event.clientY - rect.top,
          startX: event.clientX,
          startY: event.clientY,
          moved: false,
        };
        setDragging(true);
        window.addEventListener('pointermove', handleMove);
        window.addEventListener('pointerup', handleUp);
        window.addEventListener('pointercancel', handleUp);
        event.preventDefault();
      };

      const docked = geometry.mode === 'dock';
      const collapsed = docked && !hover && !open && !dragging;
      const width = collapsed ? BAR_THICKNESS : pillSize.w;
      const height = collapsed ? (geometry.dock === 'left' || geometry.dock === 'right' ? BAR_LENGTH : BAR_THICKNESS) : pillSize.h;

      const position = React.useMemo(() => {
        const W = viewport.w;
        const H = viewport.h;
        if (!docked) {
          return {
            left: clamp(geometry.x, 0, W - width),
            top: clamp(geometry.y, 0, H - height),
          };
        }
        const offset = Number.isFinite(geometry.offset) ? geometry.offset : 0.62;
        if (geometry.dock === 'left' || geometry.dock === 'right') {
          return {
            left: geometry.dock === 'left' ? 0 : W - width,
            top: clamp(offset * H - height / 2, 8, H - height - 8),
          };
        }
        return {
          left: clamp(offset * W - width / 2, 8, W - width - 8),
          top: geometry.dock === 'top' ? 0 : H - height,
        };
      }, [docked, geometry, height, viewport, width]);

      const onKeyDown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          setOpen((value) => !value);
          if (!open) load();
        }
      };

      const options = (state && state.options) || [];
      const whisper = (state && state.whisper) || { provider: '', model: '' };
      const chat = (state && state.chat) || { provider: '', model: '' };
      const slotStatus = (state && state.status) || {};
      const spend = (state && state.spend) || null;
      const balance = (state && state.balance) || null;
      const todayCost = spend ? Number(spend.today.cost || 0) : 0;
      const same = whisper.provider === chat.provider && whisper.model === chat.model;

      const dotColor = (entry) => {
        const status = entry && entry.status;
        if (status === 'online') return '#4ade80';
        if (status === 'offline') return '#f87171';
        if (status === 'cloud') return '#60a5fa';
        return '#9ca3af';
      };
      const textOf = (entry, slot) => {
        const base = describe(slot, options);
        if (!entry) return base;
        if (entry.status === 'online') return base + ' · 在线';
        if (entry.status === 'offline') return base + ' · 离线';
        return base;
      };
      const anyOffline =
        (slotStatus.whisper && slotStatus.whisper.status === 'offline') ||
        (slotStatus.chat && slotStatus.chat.status === 'offline');

      const summary = !state
        ? '桌宠模型 · 读取中'
        : same
          ? '桌宠 · ' + textOf(slotStatus.whisper, whisper)
          : '碎碎念 ' + textOf(slotStatus.whisper, whisper) + ' ／ 对话 ' + textOf(slotStatus.chat, chat);

      const rows = [];
      const buildGroup = (label, field, current) => {
        rows.push(h('div', { key: field + '-title', style: groupTitle }, label));
        rows.push(
          h(
            'button',
            {
              key: field + '-follow',
              type: 'button',
              style: itemStyle(!current.provider && !current.model),
              onClick: () => pick(field, '', ''),
              disabled: busy,
            },
            '跟随当前对话',
          ),
        );
        for (const p of options) {
          for (const m of p.models || []) {
            const active = current.provider === p.id && current.model === m.id;
            rows.push(
              h(
                'button',
                {
                  key: field + '-' + p.id + '-' + m.id,
                  type: 'button',
                  style: itemStyle(active),
                  onClick: () => pick(field, p.id, m.id),
                  disabled: busy,
                },
                p.name + ' · ' + (m.name || shortLabel(m.id)),
              ),
            );
          }
        }
      };
      buildGroup('碎碎念', 'whisper', whisper);
      buildGroup('对话', 'chat', chat);
      if (error) {
        rows.push(h('div', { key: 'err', style: { padding: '6px 8px', color: '#ff9a9a' } }, error));
      }

      const panelPlacement = {
        left: position.left + 320 > viewport.w ? 'auto' : 0,
        right: position.left + 320 > viewport.w ? 0 : 'auto',
      };
      const verticalPlacement =
        position.top > 320 ? { bottom: 'calc(100% + 8px)' } : { top: 'calc(100% + 8px)' };

      const node = h(
        'div',
        {
          style: {
            position: 'fixed',
            left: position.left,
            top: position.top,
            zIndex: 40,
            pointerEvents: 'none',
          },
        },
        open
          ? h('div', { style: Object.assign({}, panelStyle, panelPlacement, verticalPlacement), role: 'menu' }, rows)
          : null,
        h(
          'div',
          {
            ref: pillRef,
            role: 'button',
            tabIndex: 0,
            title: collapsed ? '桌宠模型（拖到别处可移动）' : '点击切换桌宠模型，拖到屏幕边缘可收起',
            style: collapsed
              ? Object.assign({}, barStyle(geometry.dock), { pointerEvents: 'auto' })
              : Object.assign({}, pillStyle, {
                  pointerEvents: 'auto',
                  cursor: dragging ? 'grabbing' : 'grab',
                  borderColor: anyOffline ? 'rgba(248,113,113,0.65)' : 'rgba(255,255,255,0.16)',
                }),
            onPointerDown: beginDrag,
            onMouseEnter: () => setHover(true),
            onMouseLeave: () => setHover(false),
            onKeyDown,
          },
          collapsed
            ? h('span', { key: 'glyph' }, '🐋')
            : [
                h('span', {
                  key: 'dot',
                  title: anyOffline ? '本地服务不可达，桌宠已回落到云端模型' : '模型路由状态',
                  style: {
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    flex: '0 0 auto',
                    background: state ? dotColor(slotStatus.whisper) : '#9ca3af',
                    boxShadow: anyOffline ? '0 0 6px rgba(248,113,113,0.9)' : 'none',
                  },
                }),
                h(
                  'span',
                  { key: 'text', style: { overflow: 'hidden', textOverflow: 'ellipsis', flex: '0 1 auto', maxWidth: 250, whiteSpace: 'nowrap' } },
                  summary,
                ),
                h('span', { key: 'break', style: { flexBasis: '100%', height: 0, order: 0 } }),
                h(
                  'span',
                  {
                    key: 'peak',
                    title: '高峰时段云端单价 ×2（08:30–24:30），闲时为 00:30–08:30',
                    style: {
                      order: 1,
                      flex: '0 0 auto',
                      padding: '1px 6px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 600,
                      background: spend && spend.peak ? 'rgba(248,113,113,0.2)' : 'rgba(74,222,128,0.2)',
                      color: spend && spend.peak ? '#f87171' : '#4ade80',
                    },
                  },
                  spend ? (spend.peak ? '峰' : '谷') : '—',
                ),
                h(
                  'span',
                  {
                    key: 'balance',
                    role: 'button',
                    title:
                      (balance
                        ? balance.ok
                          ? '账户余额'
                          : '余额读取失败'
                        : '余额未就绪') + ' · 点击立即刷新',
                    style: {
                      order: 2,
                      flex: '0 0 auto',
                      padding: '1px 6px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontVariantNumeric: 'tabular-nums',
                      background: 'rgba(74,222,128,0.14)',
                      color: '#4ade80',
                      cursor: refreshing ? 'progress' : 'pointer',
                      opacity: refreshing ? 0.55 : 1,
                    },
                    onPointerDown: (event) => event.stopPropagation(),
                    onClick: refreshBalance,
                  },
                  refreshing
                    ? '余额:刷新中…'
                    : balance && balance.total !== null && balance.total !== undefined
                      ? '余额:' + Number(balance.total).toFixed(2) + '元'
                      : '余额:--',
                ),
                h(
                  'span',
                  {
                    key: 'cost',
                    title: spend
                      ? '今日 Calls ' + spend.today.calls + ' · 输入 ' + spend.today.inputTokens + ' · 命中 ' + spend.today.cacheReadTokens + ' · 输出 ' + spend.today.outputTokens + '\\n累计 ¥' + spend.total.cost.toFixed(3) + ' · 共 ' + spend.total.calls + ' 次\\n单价 ¥/M（闲时）：命中 ' + spend.prices.cacheHitInput + ' · 未命中 ' + spend.prices.cacheMissInput + ' · 输出 ' + spend.prices.output + '（高峰 ×' + spend.prices.peakMultiplier + '，现在' + (spend.peak ? '高峰' : '闲时') + '）'
                      : '桌宠云端开销',
                    style: {
                      order: 4,
                      flex: '0 0 auto',
                      padding: '1px 6px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontVariantNumeric: 'tabular-nums',
                      background: todayCost > 0 ? 'rgba(251,191,36,0.18)' : 'rgba(255,255,255,0.08)',
                      color: todayCost > 0 ? '#fcd34d' : 'rgba(255,255,255,0.55)',
                    },
                  },
                  '¥' + todayCost.toFixed(3),
                ),
                h(
                  'span',
                  {
                    key: 'eye',
                    role: 'button',
                    title: state && state.visible
                      ? '深度隐藏：同时关闭碎碎念 / 工作状态 / 余额，停止一切模型调用与桌面窗口'
                      : '当前已深度隐藏 · 点击恢复',
                    style: { order: 3, flex: '0 0 auto', opacity: toggling ? 0.4 : 0.85, cursor: 'pointer', fontSize: 12 },
                    onPointerDown: (event) => event.stopPropagation(),
                    onClick: togglePet,
                  },
                  state && state.visible ? '👁' : '🙈',
                ),
                h('span', { key: 'chev', style: { order: 5, opacity: 0.5 } }, open ? '▾' : '▸'),
              ],
        ),
      );

      return ReactDOM.createPortal(node, document.body);
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register({ name: 'shell.overlay', id: 'pet-model-badge', order: 60 }, Badge),
        );
      },
    };
  },
});
