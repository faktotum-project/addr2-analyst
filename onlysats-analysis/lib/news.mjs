// News context for an article: items exported from the Addr1 digests (see sync-news.mjs),
// restricted to the digests published while the analysed candle was open.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function loadNews(dir) {
  let files = [];
  try { files = (await readdir(dir)).filter(name => name.endsWith('.json')).sort(); } catch { return []; }
  const digests = [];
  for (const name of files) digests.push(JSON.parse(await readFile(join(dir, name), 'utf8')));
  return digests;
}

export function candleWindow(asOfSeconds, timeframe) {
  const start = new Date(asOfSeconds * 1000);
  const end = timeframe === '1mo'
    ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
    : new Date(start.getTime() + 7 * 86400000);
  return { start: start.getTime(), end: end.getTime() };
}

// Digest items that are forecasts, or that quote an instantaneous price which would clash with the candle close.
const forecast = /previsione|prevede|pronostic|entro il 20\d\d|price prediction|obiettivo di prezzo/i;
const instantPrice = /\b\d{2,3}\.\d{3}(?:,\d+)?\s*(?:dollari|USD|USDT)/i;

export function usableItem(item) {
  if (!item.title || !item.url?.startsWith('https://')) return null;
  if (forecast.test(item.title) || forecast.test(item.text || '')) return null;
  if (instantPrice.test(item.title)) return null;
  const sentences = (item.text || '').split(/(?<=[.!?])\s+/).filter(sentence => sentence && !instantPrice.test(sentence));
  if (!sentences.length) return null;
  return { ...item, text: sentences.join(' ') };
}

export function selectNews(digests, window, rng, max) {
  const pool = [];
  const urls = new Set();
  for (const digest of digests) {
    const at = Date.parse(digest.publishedAt);
    if (!(at >= window.start && at < window.end)) continue;
    for (const item of digest.items || []) {
      const clean = usableItem(item);
      if (!clean || urls.has(clean.url)) continue;
      urls.add(clean.url);
      pool.push({ ...clean, date: digest.publishedAt.slice(0, 10) });
    }
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // Prefer a different source for each pick; fill up with whatever is left.
  const picked = [];
  const sources = new Set();
  for (const item of pool) {
    if (picked.length >= max) break;
    if (!sources.has(item.source)) { picked.push(item); sources.add(item.source); }
  }
  for (const item of pool) {
    if (picked.length >= max) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked.sort((a, b) => a.date.localeCompare(b.date));
}
