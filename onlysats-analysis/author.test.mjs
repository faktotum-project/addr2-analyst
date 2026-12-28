// Offline checks for the monthly article generator: node onlysats-analysis/author.test.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { makeArticle, TEMPLATES, VOICES } from './author.mjs';
import { createFacts, verifyTokens } from './lib/facts.mjs';
import { usableItem, selectNews, candleWindow, categorizeNews, loadNews } from './lib/news.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const load = async id => JSON.parse(await readFile(join(dir, `content/reports/${id}/summary.json`), 'utf8'));
const base = [await load('btc-1mo-2026-10-01'), await load('btc-1mo-2026-08-01')];
const paths = id => ({ id, summary: 's', candles: 'c', chart: 'ch', cycleChart: null });

// Verifier rejects an unregistered figure and accepts registered ones.
const facts = createFacts();
facts.n1(61.8);
assert.deepEqual(verifyTokens(['RSI 61,8'], facts.used), []);
assert.deepEqual(verifyTokens(['RSI 62,8'], facts.used), ['62,8']);

// Weekly reports are rejected now that the blog is strictly monthly (1mo).
const weeklyReport = structuredClone(base[0]);
weeklyReport.meta.timeframe = '1w';
assert.throws(() => makeArticle(weeklyReport, paths('btc-1w-2026-10-01'), {}), /report supportato/);

// Synthetic news: forecast and insecure URL filtered out; sentence-level price quotes dropped; categories assigned.
const digests = [{ publishedAt: '2026-10-15T19:00:00.000Z', window: 'giovedì', items: [
  { title: 'Flussi ETF bitcoin in calo', text: 'Uscite per 149 milioni di dollari.', url: 'https://www.theblock.co/news/markets/a', source: 'The Block' },
  { title: 'Previsione sul prezzo 2030', text: 'Un milione.', url: 'https://bitcoinmagazine.com/b', source: 'Bitcoin Magazine' },
  { title: 'PCE debole riduce attese Fed', text: 'Il PCE sale dello 0,2%. Bitcoin si attesta intorno a 83.700 dollari.', url: 'https://www.theblock.co/news/markets/c', source: 'The Block' },
  { title: 'Optech #423: Utreexo e Taproot', text: 'Aggiornamenti tecnici sul protocollo Bitcoin.', url: 'https://bitcoinops.org/en/newsletters/2026/10/18/', source: 'Bitcoin Optech' },
  { title: 'Rete', text: 'La difficoltà sale del 3,1%.', url: 'http://insecure.example/d', source: 'X' }
] }];
assert.equal(usableItem(digests[0].items[1]), null);
assert.equal(usableItem(digests[0].items[4]), null);
assert.equal(usableItem(digests[0].items[2]).text, 'Il PCE sale dello 0,2%.');
assert.equal(categorizeNews(digests[0].items[0]).key, 'mercati');
assert.equal(categorizeNews(digests[0].items[2]).key, 'macro');
assert.equal(categorizeNews(digests[0].items[3]).key, 'protocollo');

const w = candleWindow(base[0].meta.asOf, '1mo');
const pickedNews = selectNews(digests, w, () => 0.5, 6);
assert.equal(pickedNews.length, 3);
assert.equal(new Set(pickedNews.map(item => item.categoryKey)).size, 3, 'categorie diversificate');

// Real news digests on disk produce structured monthly timeline with summaries in both Beginner and Pro.
const realDigests = await loadNews(join(dir, 'content/news'));
if (realDigests.length) {
  const monthlyWithNews = makeArticle(base[0], paths('btc-1mo-2026-10-01'), { news: realDigests, history: [] });
  assert.ok(monthlyWithNews.beginner.newsBlock?.items?.length >= 1);
  assert.equal(monthlyWithNews.beginner.newsBlock.view, 'timeline');
  assert.equal(monthlyWithNews.pro.newsBlock.view, 'timeline');
  assert.ok(monthlyWithNews.pro.newsBlock.items.every(item => item.summary && item.category));
}

// Variation: perturbing monthly reports in sequence must rotate across all 4 layouts and 3 voices with distinct copy.
const titles = new Set();
const angles = new Set();
const bodies = new Set();
const templates = new Set();
const voices = new Set();
const history = [];

for (let i = 0; i < 40; i++) {
  const s = structuredClone(base[i % 2]);
  s.price.last = s.price.last * (1 + (i - 20) / 80);
  s.price.changePct = (i - 20) * 1.4;
  s.momentum.rsi = 20 + i * 1.8;
  s.volume.vsSma20 = 0.4 + i * 0.05;
  s.structure.supports[0].price = s.price.last * (1 - (0.01 + (i % 7) * 0.04));
  s.structure.resistances[0].price = s.price.last * (1 + (0.01 + (i % 5) * 0.05));
  const year = 2030 + Math.floor(i / 12);
  const month = String((i % 12) + 1).padStart(2, '0');
  const id = `btc-1mo-${year}-${month}-01`;
  const a = makeArticle(s, paths(id), { news: i % 2 ? digests : [], history });
  assert.ok(TEMPLATES.includes(a.style.template));
  assert.ok(VOICES.includes(a.style.voice));
  if (history.length) {
    assert.notEqual(a.style.template, history[0].style.template, `template ripetuto su ${id}`);
    assert.notEqual(a.style.voice, history[0].style.voice, `voice ripetuta su ${id}`);
    assert.notEqual(a.beginner.intro, history[0].beginner.intro, `intro identica su ${id}`);
  }
  titles.add(a.title);
  angles.add(a.style.angle);
  bodies.add(a.beginner.sections[0].body);
  templates.add(a.style.template);
  voices.add(a.style.voice);
  assert.ok(a.beginner.sections.length >= 5 && a.pro.sections.length >= 5);
  history.unshift(a);
}
assert.ok(titles.size >= 34, `titoli distinti: ${titles.size}`);
assert.ok(angles.size >= 5, `angoli distinti: ${angles.size}`);
assert.ok(bodies.size >= 34, `corpi distinti: ${bodies.size}`);
assert.equal(templates.size, 4, `tutti e 4 i template usati: ${[...templates].join(', ')}`);
assert.equal(voices.size, 3, `tutte e 3 le voci usate: ${[...voices].join(', ')}`);

// Same input, same output; avoiding recent titles, templates and voices works.
const one = makeArticle(base[0], paths('btc-1mo-x'), {});
assert.equal(JSON.stringify(one), JSON.stringify(makeArticle(base[0], paths('btc-1mo-x'), {})));
const next = makeArticle(base[0], paths('btc-1mo-x'), { history: [one] });
assert.notEqual(next.title, one.title);
assert.notEqual(next.style.template, one.style.template);
assert.notEqual(next.style.voice, one.style.voice);
assert.notEqual(next.beginner.intro, one.beginner.intro);

// Hard-coded stray figure in a phrase would be caught.
assert.ok(verifyTokens(['Il prezzo vale 999,9 volte la media. ' + JSON.stringify(one.beginner)], createFacts().used).includes('999,9'));
console.log(`OK: ${titles.size} titoli, ${angles.size} angoli, ${templates.size} layout, ${voices.size} voci su 40 report mensili simulati`);
