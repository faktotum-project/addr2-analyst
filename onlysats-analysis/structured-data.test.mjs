// Offline checks for the machine-readable outputs: node onlysats-analysis/structured-data.test.mjs
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pageDescription, renderJsonLd, renderLlmsTxt } from './lib/structured-data.mjs';

const SITE = 'https://addr2-analyst.vercel.app';
const dataJs = await readFile(new URL('./data.js', import.meta.url), 'utf8');
const articles = JSON.parse(dataJs.replace(/^window\.ONLYSATS_ARTICLES = /, '').replace(/;\s*$/, ''));
assert.ok(articles.length > 0, 'data.js contiene analisi');

const october = {
  id: 'btc-1mo-2026-10-01', page: 'analisi/btc-1mo-2026-10-01.html', title: 'Titolo', pair: 'BTC/USDT',
  asOf: '2026-10-01 00:00 UTC', generatedAt: '2026-11-01T06:22:37.660Z', lastBarClosed: true,
  price: 77582.02, changePct: -7.22, support: 64442, resistance: 109588, cycle: null,
  sources: [{ name: 'Binance spot', attribution: 'Binance', terms: 'https://www.binance.com/en/terms' }],
  proSealed: { v: 1, iv: 'IV_DI_PROVA', ct: 'TESTO_CIFRATO_PRO' },
  onchainSealed: { v: 1, iv: 'IV_DI_PROVA', ct: 'TESTO_CIFRATO_ONCHAIN' }
};
const variant = changes => ({ ...october, ...changes });
const jsonLd = article => JSON.parse(renderJsonLd(article, SITE));
const measuredNames = dataset => dataset.variableMeasured.map(({ name }) => name);

for (const article of [...articles, october]) {
  const description = pageDescription(article);
  assert.ok(description.length <= 155, description);
  assert.match(description, /^Bitcoin ha chiuso [a-z]+ \d{4} a .+\.$/);

  const parsed = jsonLd(article);
  assert.equal(parsed.url, `${SITE}/${article.page}`);
  assert.equal(parsed.headline, article.title);
  assert.equal(parsed.inLanguage, 'it');
  assert.deepEqual(parsed.isBasedOn[0].variableMeasured.map(({ value }) => value),
    [article.price, article.changePct, article.support, article.resistance]);

  const outputs = description + renderJsonLd(article, SITE) + renderLlmsTxt([article], SITE);
  for (const envelope of [article.proSealed, article.onchainSealed].filter(Boolean)) {
    assert.ok(envelope.ct);
    assert.ok(!outputs.includes(envelope.ct) && !outputs.includes(envelope.iv), 'contenuto cifrato in uscita');
  }
}

assert.equal(pageDescription(october),
  "Bitcoin ha chiuso ottobre 2026 a 77.582 USDT, in calo del 7,2% nel mese. L'analisi spiega il contesto e i livelli da osservare.");
for (const [changePct, expected] of [
  [0, 'senza variazioni di rilievo nel mese'], [-0.04, 'senza variazioni di rilievo nel mese'],
  [0.4, 'in rialzo dello 0,4% nel mese'], [-1.2, "in calo dell'1,2% nel mese"], [8, "in rialzo dell'8,0% nel mese"],
  [-11.5, "in calo dell'11,5% nel mese"], [18, 'in rialzo del 18,0% nel mese'], [-83.1, "in calo dell'83,1% nel mese"]
]) assert.ok(pageDescription(variant({ changePct })).includes(expected), expected);

const longDescription = pageDescription(variant({ asOf: '2026-09-01 00:00 UTC', price: 123456789012, changePct: 1234567890123 }));
assert.ok(longDescription.length <= 155 && longDescription.endsWith('nel mese.'), longDescription);

const december = jsonLd(variant({ asOf: '2026-12-01 00:00 UTC', generatedAt: '2027-01-01T00:20:00Z' })).isBasedOn[0];
assert.equal(december.temporalCoverage, '2026-12-01/2026-12-31');
assert.equal(december.variableMeasured[0].name, 'Chiusura di dicembre 2026');
assert.match(december.variableMeasured[0].description, /31 dicembre 2026/);
const january = jsonLd(variant({ asOf: '2027-01-01 00:00 UTC' })).isBasedOn[0];
assert.equal(january.temporalCoverage, '2027-01-01/2027-01-31');
assert.equal(jsonLd(variant({ asOf: '2028-02-01 00:00 UTC' })).isBasedOn[0].temporalCoverage, '2028-02-01/2028-02-29');

const hostileTitle = '</script><script>alert(1)</script><!--\u{2028}\u{2029}"\\';
const hostile = variant({ title: hostileTitle });
assert.doesNotMatch(renderJsonLd(hostile, SITE), /[<\u{2028}\u{2029}]/u);
assert.equal(jsonLd(hostile).headline, hostileTitle);
assert.ok(!renderLlmsTxt([hostile], SITE).includes('<script>'));

const undatedCycle = { wma200: 67389, priceTo200wMA: 1.157 };
const emptyCycle = { asOf: '2026-11-01 00:00 UTC', wma200: null, priceTo200wMA: null };
for (const cycle of [null, undatedCycle, emptyCycle]) assert.equal(jsonLd(variant({ cycle })).isBasedOn.length, 1);
const datedCycle = jsonLd(variant({ cycle: { ...undatedCycle, asOf: '2026-11-01 00:00 UTC' } })).isBasedOn[1];
assert.equal(datedCycle.temporalCoverage, '2026-11-01');
assert.equal(datedCycle.variableMeasured.length, 2);
assert.deepEqual(measuredNames(jsonLd(variant({ support: null })).isBasedOn[0]),
  ['Chiusura di ottobre 2026', 'Variazione di ottobre 2026', 'Resistenza a fine ottobre 2026']);

assert.deepEqual(jsonLd(october).hasPart.map(part => part.isAccessibleForFree), [true, false]);
assert.deepEqual(jsonLd(variant({ proSealed: null })).hasPart.map(part => part.isAccessibleForFree), [true]);

const oldestFirst = [...articles].sort((a, b) => a.asOf.localeCompare(b.asOf));
const llmsTxt = renderLlmsTxt(oldestFirst, `${SITE}/`);
assert.match(llmsTxt, /^# OnlySats Analysis\n\n> .+\n/);
assert.equal(llmsTxt, renderLlmsTxt(articles, SITE));
const listedPages = [...llmsTxt.matchAll(/^- \[[A-Z][a-z]+ \d{4}\]\((\S+)\): chiusura a /gm)].map(match => match[1]);
assert.deepEqual(listedPages, [...oldestFirst].reverse().map(article => `${SITE}/${article.page}`));

assert.throws(() => pageDescription(variant({ lastBarClosed: false })), /non chiusa/);
assert.throws(() => pageDescription(variant({ asOf: 'ieri' })), /Data non valida/);

console.log(`OK: dati strutturati verificati su ${articles.length} analisi pubblicate e sui casi ostili`);
