// Offline checks for the article generator: node onlysats-analysis/author.test.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { makeArticle } from './author.mjs';
import { createFacts, verifyTokens } from './lib/facts.mjs';
import { usableItem, selectNews, candleWindow } from './lib/news.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const load = async id => JSON.parse(await readFile(join(dir, `content/reports/${id}/summary.json`), 'utf8'));
const base = [await load('btc-1w-2026-09-14'), await load('btc-1mo-2026-08-01')];
const paths = id => ({ id, summary: 's', candles: 'c', chart: 'ch', cycleChart: null });

// Verifier rejects an unregistered figure and accepts registered ones.
const facts = createFacts();
facts.n1(61.8);
assert.deepEqual(verifyTokens(['RSI 61,8'], facts.used), []);
assert.deepEqual(verifyTokens(['RSI 62,8'], facts.used), ['62,8']);

// Synthetic news: one forecast and one price quote must be filtered out; sentence-level price quotes are dropped.
const digests = [{ publishedAt: '2026-09-17T19:00:00.000Z', items: [
  { title: 'Flussi ETF in calo', text: 'Uscite per 149 milioni di dollari.', url: 'https://www.theblock.co/a', source: 'The Block' },
  { title: 'Previsione sul prezzo 2030', text: 'Un milione.', url: 'https://bitcoinmagazine.com/b', source: 'Bitcoin Magazine' },
  { title: 'PCE debole', text: 'Il PCE sale dello 0,2%. Bitcoin si attesta intorno a 83.700 dollari.', url: 'https://www.theblock.co/c', source: 'The Block' },
  { title: 'Rete', text: 'La difficoltà sale del 3,1%.', url: 'http://insecure.example/d', source: 'X' }
] }];
assert.equal(usableItem(digests[0].items[1]), null);
assert.equal(usableItem(digests[0].items[3]), null);
assert.equal(usableItem(digests[0].items[2]).text, 'Il PCE sale dello 0,2%.');
const w = candleWindow(base[0].meta.asOf, '1w');
assert.equal(selectNews(digests, w, () => 0.5, 3).length, 2);

// Variation: perturbing one report in many ways must give distinct titles and angles, all verified.
const titles = new Set();
const angles = new Set();
const bodies = new Set();
for (let i = 0; i < 40; i++) {
  const s = structuredClone(base[i % 2]);
  s.price.last = s.price.last * (1 + (i - 20) / 80);
  s.price.changePct = (i - 20) * 0.9;
  s.momentum.rsi = 20 + i * 1.8;
  s.volume.vsSma20 = 0.4 + i * 0.05;
  s.structure.supports[0].price = s.price.last * (1 - (0.01 + (i % 7) * 0.04));
  s.structure.resistances[0].price = s.price.last * (1 + (0.01 + (i % 5) * 0.05));
  const id = `btc-${s.meta.timeframe}-2030-01-${String(i + 1).padStart(2, '0')}`;
  const a = makeArticle(s, paths(id), { news: i % 3 ? digests : [], history: [] });
  titles.add(a.title); angles.add(a.style.angle); bodies.add(a.beginner.sections[0].body);
  assert.ok(a.beginner.sections.length >= 5 && a.pro.sections.length >= 5);
}
assert.ok(titles.size >= 30, `titoli distinti: ${titles.size}`);
assert.ok(angles.size >= 5, `angoli distinti: ${angles.size}`);
assert.ok(bodies.size >= 30);

// Same input, same output; avoiding recent titles works.
const one = makeArticle(base[0], paths('btc-1w-x'), {});
assert.equal(JSON.stringify(one), JSON.stringify(makeArticle(base[0], paths('btc-1w-x'), {})));
const next = makeArticle(base[0], paths('btc-1w-x'), { history: [{ id: 'btc-1w-prev', title: one.title, style: { angle: one.style.angle } }] });
assert.notEqual(next.title, one.title);

// Hard-coded stray figure in a phrase would be caught: simulate by verifying a doctored article.
assert.ok(verifyTokens(['Il prezzo vale 999,9 volte la media. ' + JSON.stringify(one.beginner)], createFacts().used).includes('999,9'));
console.log(`OK: ${titles.size} titoli, ${angles.size} angoli distinti su 40 report simulati`);
