// Offline checks for the monthly article generator: node onlysats-analysis/author.test.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { makeArticle, buildUiCopy, miniSummary, TEMPLATES, VOICES } from './author.mjs';
import { DEFINITIONS, SECTION_TITLES } from './lib/beginner.mjs';
import { createFacts, verifyTokens } from './lib/facts.mjs';
import { usableItem, selectNews, candleWindow, categorizeNews, loadNews } from './lib/news.mjs';
import { readabilityProblems } from './lib/readability.mjs';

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

// Beginner contract shared by every article: fixed sections, readable copy, one disclaimer in its own closing
// paragraph, glossary terms in the text, no claim that a computed level is the first or the only one.
const beginnerText = ({ beginner }) => [beginner.intro, ...beginner.sections.map(section => section.body)].join('\n\n');
const sentencesOf = article => [beginnerText(article), article.beginner.newsBlock?.intro ?? '']
  .flatMap(text => text.split(/\n{2,}|(?<=[.!?])\s+/)).filter(Boolean);
const repeatable = sentence => Object.values(DEFINITIONS).includes(sentence) || /previsioni o consigli/.test(sentence);
const sharedSentences = (left, right) => {
  const seen = new Set(sentencesOf(left));
  return sentencesOf(right).filter(sentence => seen.has(sentence) && !repeatable(sentence));
};
function assertBeginner(article) {
  const { title, id, beginner } = article;
  const text = beginnerText(article);
  assert.deepEqual(readabilityProblems({ title, ...beginner }), [], id);
  assert.deepEqual(beginner.sections.map(section => section.title), SECTION_TITLES, id);
  assert.equal([text, beginner.newsBlock?.intro].join('\n').match(/previsioni|consigli/g).length, 2, `una sola avvertenza su ${id}`);
  assert.match(beginner.sections[2].body, /\n\n[^\n]*previsioni o consigli di investimento\.$/, id);
  for (const definition of Object.values(DEFINITIONS)) assert.equal(text.split(definition).length, 2, `definizione mancante o ripetuta su ${id}`);
  assert.ok(beginner.glossary.length >= 3, id);
  for (const { term } of beginner.glossary) assert.ok(text.toLowerCase().includes(term.toLowerCase()), `${term} assente su ${id}`);
  assert.doesNotMatch(text, /prim[oa] (?:supporto|resistenza)|conta soprattutto|nuovo record|moderato/, id);
  assert.doesNotMatch(`${title}\n${text}`, /\ba a(?:prile|gosto)|\bdi il\b|\bdel (?:0,|1,|1%|8|11[,%])|undefined|NaN|null|false/, id);
}

// The four real reports, in publishing order and with the real news.
const months = ['08', '09', '10', '11'];
const summaries = await Promise.all(months.map(month => load(`btc-1mo-2026-${month}-01`)));
const publishedNews = await loadNews(join(dir, 'content/news'));
function publishInOrder(reports, news = []) {
  const published = [];
  reports.forEach((summary, index) => {
    const id = `btc-1mo-${summary.meta.asOfIso.slice(0, 10)}`;
    const article = makeArticle(summary, paths(id), { news, history: published, previousSummary: reports[index - 1] });
    assertBeginner(article);
    if (published.length) assert.deepEqual(sharedSentences(published[0], article), [], `frasi ripetute su ${id}`);
    published.unshift(article);
  });
  return published.reverse();
}
const realArticles = publishInOrder(summaries, publishedNews);
const [august, september, october, november] = realArticles.map(beginnerText);
assert.match(realArticles[3].beginner.sections[0].body, /^[^.]*(?:\.\d{3}[^.]*)?\bsupporto indicato a ottobre, intorno a 64\.400 USDT/, 'il supporto perso apre novembre');
assert.match(november, /calcolo automatico non (?:indica|trova) un supporto utile a poca distanza/);
assert.doesNotMatch(november, /16\.[34]\d\d|60\.957|61\.000/);
assert.match(november, /vale meno della metà del suo record/);
assert.match(september, /zone di prezzo indicate ad agosto/);
assert.match(october, /circa 77\.600 USDT/);
assert.doesNotMatch(august, /ultimi quattro anni|record/);

// Without the previous report there is no continuity claim; a report that is not the previous month is refused.
assert.doesNotMatch(beginnerText(makeArticle(summaries[3], paths('btc-1mo-alone'), {})), /ottobre era|indicat[oaie] a ottobre/);
assert.throws(() => makeArticle(summaries[3], paths('btc-1mo-gap'), { previousSummary: summaries[1] }), /non contiguo/);

// Hypothetical months after November: a month built from the one before, with its own close, levels and daily price.
function followingMonth(before, { ratio, support, resistance, dailyRatio = 1, day = 1 }) {
  const s = structuredClone(before);
  const start = new Date(before.meta.asOf * 1000);
  const at = (offset, date) => new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + offset, date));
  const open = before.price.last;
  const last = open * ratio;
  s.meta.asOf = at(1, 1) / 1000;
  s.meta.asOfIso = `${at(1, 1).toISOString().slice(0, 10)} 00:00 UTC`;
  Object.assign(s.price, { open, last, high: Math.max(open, last) * 1.03, low: Math.min(open, last) * 0.96, changePct: (ratio - 1) * 100 });
  Object.assign(s.cycle, { asOf: `${at(2, day).toISOString().slice(0, 10)} 00:00 UTC`, price: last * dailyRatio });
  s.structure.supports[0].price = support;
  s.structure.resistances[0].price = resistance;
  return s;
}
const recovery = followingMonth(summaries[3], { ratio: 1.16, support: 64700, resistance: 109588 });
const relapse = followingMonth(recovery, { ratio: 0.93, support: 57900, resistance: 74000, dailyRatio: 0.95, day: 6 });
const [, , december, january] = publishInOrder([summaries[2], summaries[3], recovery, relapse]).map(beginnerText);
assert.match(december, /resistenza indicata a novembre, intorno a 66\.700 USDT/);
assert.match(december, /non (?:indica|trova) una resistenza utile a poca distanza/);
assert.match(january, /supporto indicato a dicembre/);
assert.match(january, /6 febbraio 2027 (?:il prezzo era già sceso|era) a circa 61\.100 USDT/);
assert.match(january, /intorno a 68\.400 USDT il 6 febbraio 2027/);
const still = followingMonth(summaries[3], { ratio: 1.004, support: 16381, resistance: 66737 });
const slide = followingMonth(still, { ratio: 0.8, support: 40000, resistance: 60000 });
publishInOrder([summaries[3], still, slide]);

// Edge cases around the daily price and the record.
const variant = change => {
  const s = structuredClone(base[0]);
  change(s);
  const article = makeArticle(s, paths('btc-1mo-variant'), {});
  assertBeginner(article);
  return beginnerText(article);
};
assert.match(variant(s => { s.structure.resistances[0].price = s.price.last * 1.1; s.cycle.price = s.price.last * 1.12; }), /Il 1° novembre 2026 il prezzo aveva già superato questa zona: era a circa 86\.900 USDT/);
assert.match(variant(s => { s.cycle.price = s.structure.supports[0].price * 0.98; }), /Il 1° novembre 2026 il prezzo era già sceso sotto questa zona/);
assert.match(variant(s => { s.cycle.athClose = s.price.last; s.cycle.price = s.price.last * 0.99; }), /al suo prezzo di chiusura più alto/);
assert.match(variant(s => { s.cycle.price = s.cycle.athClose = s.price.last * 1.02; }), /vicino ai suoi prezzi più alti/);
assert.doesNotMatch(variant(s => { s.cycle.price = s.cycle.athClose = s.price.last * 1.2; }), /record/);
assert.doesNotMatch(variant(s => { s.price.changePct = 0.4; }), /100 USDT|0,4/);

// Telegram summary: month named by its close, plain words, and the line notify-telegram.mjs replaces with the link.
const telegram = miniSummary(summaries[3], realArticles[3]).split('\n');
assert.equal(telegram.length, 6);
assert.equal(telegram[1], realArticles[3].title);
assert.equal(telegram[2], 'Chiusura di novembre 2026: 59.613 USDT (−23,2% in un mese).');
assert.equal(telegram[4], 'Lettura completa: #btc-1mo-2026-11-01');
assert.doesNotMatch(telegram.join('\n'), /UTC|RSI|[Cc]andela|[Ss]egnali/);

// UI copy is the same every month, whatever the layout.
for (const template of TEMPLATES) {
  const { templateLabel, voice, ...fixed } = buildUiCopy(template, 'mappa', '1mo', 'btc-1mo-x');
  assert.ok(templateLabel);
  assert.equal(voice, 'mappa');
  assert.deepEqual(fixed, {
    chartTitle: 'Il prezzo mese per mese',
    readingTitle: 'La lettura del mese',
    asideTitle: 'Dati tecnici',
    glossaryTitle: 'Parole usate qui',
    newsTitle: 'Le notizie del mese',
    archiveTitle: 'Tutte le analisi'
  });
}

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
if (publishedNews.length) {
  const monthlyWithNews = makeArticle(base[0], paths('btc-1mo-2026-10-01'), { news: publishedNews, history: [] });
  assert.ok(monthlyWithNews.beginner.newsBlock?.items?.length >= 1);
  assert.equal(monthlyWithNews.beginner.newsBlock.view, 'timeline');
  assert.equal(monthlyWithNews.pro.newsBlock.view, 'timeline');
  assert.ok(monthlyWithNews.pro.newsBlock.items.every(item => item.summary && item.category));
}

// Variation: perturbing monthly reports in sequence must rotate across all 4 layouts and 3 voices with distinct copy.
// Each simulated month moves the report dates and scales the month's prices, so the copy meets every month name.
const titles = new Set();
const angles = new Set();
const bodies = new Set();
const templates = new Set();
const voices = new Set();
const proOrders = new Set();
const history = [];
let previousReport = null;

for (let i = 0; i < 40; i++) {
  const s = structuredClone(base[i % 2]);
  const year = 2030 + Math.floor(i / 12);
  const month = i % 12;
  const scale = 1 + (i - 20) / 80;
  for (const key of ['last', 'open', 'high', 'low']) s.price[key] *= scale;
  s.meta.asOf = Date.UTC(year, month, 1) / 1000;
  s.meta.asOfIso = `${new Date(s.meta.asOf * 1000).toISOString().slice(0, 10)} 00:00 UTC`;
  if (s.cycle) {
    s.cycle.asOf = `${new Date(Date.UTC(year, month + 1, 1 + i % 12)).toISOString().slice(0, 10)} 00:00 UTC`;
    s.cycle.price *= scale * (1 + (i % 9 - 4) / 40);
    s.cycle.priceTo200wMA = s.cycle.price / s.cycle.wma200;
  }
  s.price.changePct = (i - 20) * 1.4;
  s.momentum.rsi = 20 + i * 1.8;
  s.volume.vsSma20 = 0.4 + i * 0.05;
  s.structure.supports[0].price = s.price.last * (1 - (0.01 + (i % 7) * 0.04));
  s.structure.resistances[0].price = s.price.last * (1 + (0.01 + (i % 5) * 0.05));
  const id = `btc-1mo-${s.meta.asOfIso.slice(0, 10)}`;
  const monthDigests = [{ ...digests[0], publishedAt: new Date(Date.UTC(year, month, 15, 19)).toISOString() }];
  const a = makeArticle(s, paths(id), { news: i % 2 ? monthDigests : [], history, previousSummary: previousReport });
  previousReport = s;
  assertBeginner(a);
  assert.equal(Boolean(a.beginner.newsBlock), i % 2 === 1);
  assert.ok(TEMPLATES.includes(a.style.template));
  assert.ok(VOICES.includes(a.style.voice));
  if (history.length) {
    assert.notEqual(a.style.template, history[0].style.template, `template ripetuto su ${id}`);
    assert.notEqual(a.style.voice, history[0].style.voice, `voice ripetuta su ${id}`);
    assert.notEqual(a.beginner.intro, history[0].beginner.intro, `intro identica su ${id}`);
    assert.deepEqual(sharedSentences(history[0], a), [], `frasi ripetute su ${id}`);
  }
  titles.add(a.title);
  angles.add(a.style.angle);
  bodies.add(a.beginner.sections[0].body);
  templates.add(a.style.template);
  voices.add(a.style.voice);
  proOrders.add(a.style.layout);
  assert.ok(a.pro.intro && a.pro.sections.length >= 5);
  history.unshift(a);
}
assert.ok(titles.size >= 34, `titoli distinti: ${titles.size}`);
assert.ok(angles.size >= 5, `angoli distinti: ${angles.size}`);
assert.ok(bodies.size >= 34, `corpi distinti: ${bodies.size}`);
assert.equal(templates.size, 4, `tutti e 4 i template usati: ${[...templates].join(', ')}`);
assert.equal(voices.size, 3, `tutte e 3 le voci usate: ${[...voices].join(', ')}`);

assert.equal(proOrders.size, 4, 'ordine delle sezioni Pro variabile');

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
