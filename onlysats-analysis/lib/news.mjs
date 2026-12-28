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

const CATEGORY_RULES = [
  {
    key: 'protocollo',
    label: 'Protocollo & Tech',
    match: /(bitcoinops\.org|\boptech\b|\bbip\b|taproot|utreexo|lightning|\beclair\b|wallet|privacy|shielded|vulnerabilit|protocollo|slipstream)/i
  },
  {
    key: 'regolamentazione',
    label: 'Regolamentazione',
    match: /(\/regulation|\/policy|\bsec\b|clarity act|sanzion|sanction|\bcftc\b|normativ|\bpolicy\b|legge|disegno di legge|\bmica\b|voto di chiusura)/i
  },
  {
    key: 'macro',
    label: 'Macro',
    match: /(\bfed\b|\bpce\b|inflazion|tassi di interesse|rialzo (?:fed|tassi)|deprezzamento|svalutazione|riacquisto del debito|rendimenti dei treasury|mercato del treasury|\btreasury\b)/i
  },
  {
    key: 'mercati',
    label: 'Mercati & ETF',
    match: /(\/markets|\betf\b|inflow|outflow|affluss|defluss|flussi netti|\bfbtc\b|\bibit\b|futures|benchmark|trimestre)/i
  },
  {
    key: 'mining',
    label: 'Mining & Rete',
    match: /(mining|\bminer\b|hashrate|petahash|exahash|difficolt|mining pool|sazmining|\bmara\b|\bhive\b|halving)/i
  },
  {
    key: 'adozione',
    label: 'Adozione & Aziende',
    match: /(custody|banca|bancari|saylor|\bstrategy\b|istituzional|tesoreria|aziend|corporate|t\. rowe price)/i
  }
];

export function categorizeNews(item) {
  const haystack = `${item.url || ''} ${item.source || ''} ${item.title || ''} ${item.text || item.summary || ''}`;
  for (const rule of CATEGORY_RULES) {
    if (rule.match.test(haystack)) return { key: rule.key, label: rule.label };
  }
  return { key: 'contesto', label: 'Contesto' };
}

export function usableItem(item) {
  if (!item.title || !item.url?.startsWith('https://')) return null;
  if (forecast.test(item.title) || forecast.test(item.text || '')) return null;
  if (instantPrice.test(item.title)) return null;
  const sentences = (item.text || '').split(/(?<=[.!?])\s+/).filter(sentence => sentence && !instantPrice.test(sentence));
  if (!sentences.length) return null;
  const text = sentences.join(' ');
  const { key: categoryKey, label: category } = categorizeNews({ ...item, text });
  return { ...item, text, summary: text, category, categoryKey };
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
      pool.push({
        ...clean,
        date: digest.publishedAt.slice(0, 10),
        window: digest.window || null
      });
    }
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // Prefer distinct categories and distinct sources first, then distinct categories, then distinct sources.
  const picked = [];
  const categories = new Set();
  const sources = new Set();
  const add = item => {
    picked.push(item);
    categories.add(item.categoryKey);
    sources.add(item.source);
  };
  for (const item of pool) {
    if (picked.length >= max) break;
    if (!categories.has(item.categoryKey) && !sources.has(item.source)) add(item);
  }
  for (const item of pool) {
    if (picked.length >= max) break;
    if (!picked.includes(item) && !categories.has(item.categoryKey)) add(item);
  }
  for (const item of pool) {
    if (picked.length >= max) break;
    if (!picked.includes(item) && !sources.has(item.source)) add(item);
  }
  for (const item of pool) {
    if (picked.length >= max) break;
    if (!picked.includes(item)) add(item);
  }
  return picked.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
