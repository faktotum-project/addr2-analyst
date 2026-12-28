#!/usr/bin/env node
// Rewrite the copy of the published monthly articles with the current generator, from the reports on disk:
//   node onlysats-analysis/refresh.mjs && node onlysats-analysis/build.mjs
// Only the ids are read from content/articles.json. The network section comes from content/onchain/ when it exists.
import { readFile, writeFile, rename, readdir, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeArticle } from './author.mjs';
import { loadNews } from './lib/news.mjs';
import { parsePeriodId, periodId, previousPeriodStart } from './lib/onchain.mjs';
import { loadOnchainSection } from './lib/onchain-section.mjs';

const siteDir = dirname(fileURLToPath(import.meta.url));
const contentFile = join(siteDir, 'content/articles.json');
const exists = file => access(join(siteDir, file)).then(() => true, () => false);

const publishedIds = JSON.parse(await readFile(contentFile, 'utf8')).map(entry => entry.id);
const news = await loadNews(join(siteDir, 'content/news'));
const ids = (await readdir(join(siteDir, 'content/reports'))).filter(id => id.startsWith('btc-1mo-')).sort();
for (const id of publishedIds) {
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
  const summary = summaries.get(id);
  const article = makeArticle(summary, paths, { news, history: refreshed, previousSummary: previousSummaryOf(id) });
  const onchain = await loadOnchainSection(siteDir, id, summary);
  refreshed.unshift({ ...article, ...(onchain ? { onchain } : {}) });
  console.log(`${id}: ${article.title}${onchain ? ' (con sezione rete)' : ''}`);
}

await writeFile(`${contentFile}.tmp`, JSON.stringify(refreshed, null, 2) + '\n');
await rename(`${contentFile}.tmp`, contentFile);
