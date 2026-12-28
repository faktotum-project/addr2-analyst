#!/usr/bin/env node
// Rewrite the copy of the published monthly articles with the current generator, from the reports on disk:
//   node onlysats-analysis/refresh.mjs [--pro id,id] && node onlysats-analysis/build.mjs
// The sealed Pro reading and the on-chain section stay byte for byte the same. A Pro reading is written
// again only when it does not exist yet or its id is listed in --pro (both need the Pro key).
import { readFile, writeFile, rename, readdir, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { makeArticle } from './author.mjs';
import { loadNews } from './lib/news.mjs';
import { parsePeriodId, periodId, previousPeriodStart } from './lib/onchain.mjs';
import { loadMasterKey, seal } from './lib/seal.mjs';

const siteDir = dirname(fileURLToPath(import.meta.url));
const contentFile = join(siteDir, 'content/articles.json');
const { values: args } = parseArgs({ options: { pro: { type: 'string', default: '' } } });
const rewritePro = new Set(args.pro.split(',').map(value => value.trim()).filter(Boolean));
const exists = file => access(join(siteDir, file)).then(() => true, () => false);

const published = new Map(JSON.parse(await readFile(contentFile, 'utf8')).map(entry => [entry.id, entry]));
const news = await loadNews(join(siteDir, 'content/news'));
const ids = (await readdir(join(siteDir, 'content/reports'))).filter(id => id.startsWith('btc-1mo-')).sort();
for (const id of [...published.keys(), ...rewritePro]) {
  if (!ids.includes(id)) throw new Error(`Manca il report di ${id}`);
}

const summaries = new Map(await Promise.all(ids.map(async id => [
  id, JSON.parse(await readFile(join(siteDir, `content/reports/${id}/summary.json`), 'utf8'))
])));
function previousSummaryOf(id) {
  const { tf, start } = parsePeriodId(id);
  return summaries.get(periodId(tf, previousPeriodStart(tf, start)));
}

const refreshed = [];
for (const id of ids) {
  const paths = {
    id,
    summary: `content/reports/${id}/summary.json`,
    candles: `content/reports/${id}/candles.json`,
    chart: `assets/${id}-chart.html`,
    cycleChart: await exists(`assets/${id}-cycle.html`) ? `assets/${id}-cycle.html` : null
  };
  const { pro, ...article } = makeArticle(summaries.get(id), paths, { news, history: refreshed, previousSummary: previousSummaryOf(id) });
  const previous = published.get(id);
  const keepPro = previous?.proSealed && !rewritePro.has(id);
  refreshed.unshift({
    ...article,
    proSealed: keepPro ? previous.proSealed : seal(loadMasterKey(), id, 'pro', pro),
    ...(previous?.onchainSealed ? { onchainSealed: previous.onchainSealed } : {})
  });
  console.log(`${id}: ${article.title} (Pro ${keepPro ? 'invariata' : 'riscritta'})`);
}

await writeFile(`${contentFile}.tmp`, JSON.stringify(refreshed, null, 2) + '\n');
await rename(`${contentFile}.tmp`, contentFile);
