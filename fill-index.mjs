#!/usr/bin/env node
/**
 * 填索引占位符：node fill-index.mjs --owner <用户名> --sha <40位SHA> [--author "名字"] [--repo dsh-pet-model-badge]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const indexPath = join(here, 'docs', 'index.json');

const args = process.argv.slice(2);
const get = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const owner = get('owner');
const sha = get('sha');
const author = get('author', owner);
const repo = get('repo', 'dsh-pet-model-badge');

if (!owner || !sha) {
  console.error('用法: node fill-index.mjs --owner <GitHub用户名> --sha <40位commit SHA> [--author "显示名"]');
  process.exit(1);
}
if (!/^[0-9a-f]{40}$/i.test(sha)) {
  console.error(`SHA 必须是 40 位十六进制，收到: ${sha} (${sha.length} 位)`);
  process.exit(1);
}

const raw = readFileSync(indexPath, 'utf8');
const index = JSON.parse(raw);
const plugin = index.plugins?.[0];
if (!plugin) {
  console.error('index.json 里没有 plugins[0]');
  process.exit(1);
}

const url = `https://github.com/${owner}/${repo}`;
plugin.author = author;
plugin.homepage = `${url}#readme`;
plugin.repository = { url };
const version = plugin.versions?.[0];
if (!version) {
  console.error('index.json 里没有 versions[0]');
  process.exit(1);
}
version.source = { type: 'git', url, commit: sha };
version.publishTimestamp = Math.floor(Date.now() / 1000);

writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`, 'utf8');

console.log('已写入 docs/index.json');
console.log('  仓库  :', url);
console.log('  版本  :', version.version, '· SHA', sha.slice(0, 8) + '…');
console.log('  索引  :', `https://${owner}.github.io/${repo}/index.json`);
console.log('\n下一步：把这个改动提交到仓库（网页上编辑 docs/index.json 粘贴即可）。');
