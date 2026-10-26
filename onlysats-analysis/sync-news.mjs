#!/usr/bin/env node
// Runs on the machine that hosts Addr1: exports the published digests as news context for the articles.
// Only digests that passed the automatic check and ended with "OK" in the Addr1 log are exported.
//   node onlysats-analysis/sync-news.mjs [--push] [--dry-run] [--output <dir>] [--logs <dir>]
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';
import { homedir } from 'node:os';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
const siteDir = dirname(fileURLToPath(import.meta.url));
const workspace = join(homedir(), '.openclaw/workspace/workspace');
const { values: args } = parseArgs({ options: {
  push: { type: 'boolean', default: false },
  'dry-run': { type: 'boolean', default: false },
  output: { type: 'string', default: join(workspace, 'output') },
  logs: { type: 'string', default: join(workspace, 'logs') }
} });
const newsDir = join(siteDir, 'content/news');

const hostNames = {
  'theblock.co': 'The Block', 'bitcoinmagazine.com': 'Bitcoin Magazine', 'bitcoinops.org': 'Bitcoin Optech',
  'news.bitcoin.com': 'Bitcoin.com News', 'cnbc.com': 'CNBC', 'reuters.com': 'Reuters', 'bloomberg.com': 'Bloomberg', 'ft.com': 'Financial Times'
};
const sourceOf = url => {
  const host = new URL(url).hostname.replace(/^www\./, '');
  return hostNames[host] || host;
};

export function parseDigest(markdown) {
  const items = [];
  for (const block of markdown.split(/\n\s*\n/)) {
    const lines = block.split('\n').map(line => line.trim()).filter(Boolean);
    if (!lines[0]?.startsWith('▪️')) continue;
    const title = lines[0].replace(/^▪️\s*/, '');
    if (/^numeri di rete/i.test(title)) continue;
    const link = lines.find(line => line.startsWith('🔗'));
    const url = link?.replace(/^🔗\s*/, '').trim();
    const text = lines.slice(1).filter(line => !line.startsWith('🔗')).join(' ');
    if (!title || !text || !url?.startsWith('https://')) continue;
    items.push({ title, text, url, source: sourceOf(url) });
  }
  return items;
}

// Backups whose run finished with "ADDR1 END ... OK" were actually published.
async function publishedBackups() {
  const published = new Set();
  for (const name of await readdir(args.logs).catch(() => [])) {
    if (!name.endsWith('.log')) continue;
    let last = null;
    for (const line of (await readFile(join(args.logs, name), 'utf8')).split('\n')) {
      const backup = line.match(/Backup:\s*(\S+\.md)/);
      if (backup) last = basename(backup[1]);
      else if (/ADDR1 END .* — OK/.test(line) && last) { published.add(last); last = null; }
      else if (/ADDR1 END/.test(line)) last = null;
    }
  }
  return published;
}

const published = await publishedBackups();
const written = [];
for (const name of (await readdir(args.output)).sort()) {
  const match = name.match(/^digest_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})_(giovedì|domenica)\.md$/);
  if (!match || !published.has(name)) continue;
  const check = await readFile(join(args.output, name.replace(/\.md$/, '.check.txt')), 'utf8').catch(() => '');
  if (!check.startsWith('SUPERATA')) continue;
  const [, y, mo, d, h, mi, window] = match;
  // The backup name carries the local time of the machine running Addr1.
  const publishedAt = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)).toISOString();
  const items = parseDigest(await readFile(join(args.output, name), 'utf8'));
  if (items.length < 3) continue;
  const file = join(newsDir, `${y}-${mo}-${d}-${window.normalize('NFD').replace(/\p{M}/gu, '')}.json`);
  const content = JSON.stringify({ publishedAt, window, items }, null, 2) + '\n';
  if (await readFile(file, 'utf8').catch(() => null) === content) continue;
  written.push(basename(file));
  if (!args['dry-run']) { await mkdir(newsDir, { recursive: true }); await writeFile(file, content); }
}
console.log(written.length ? `Notizie esportate: ${written.join(', ')}` : 'Nessun digest nuovo da esportare.');

if (args.push && written.length && !args['dry-run']) {
  const repo = join(siteDir, '..');
  const git = (...cmd) => exec('git', cmd, { cwd: repo });
  await git('add', 'onlysats-analysis/content/news');
  await git('commit', '-m', `OnlySats: notizie dai digest (${written.length})`, '--', 'onlysats-analysis/content/news');
  await git('pull', '--rebase', '--autostash', 'origin', 'main');
  await git('push', 'origin', 'HEAD:main');
  console.log('Notizie pubblicate nel repository.');
}
