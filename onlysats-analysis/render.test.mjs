// Offline checks for per-article static HTML rendering: node onlysats-analysis/render.test.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { TEMPLATES, buildUiCopy } from './author.mjs';
import { renderArticlePage, renderNewsBlockHtml } from './lib/render.mjs';
import { renderHomePage } from './lib/home.mjs';

const dir = dirname(fileURLToPath(import.meta.url));

const sampleArticle = (id, template) => ({
  id,
  page: `analisi/${id}.html`,
  template,
  uiCopy: { ...buildUiCopy(template, 'cronaca', '1mo', id), chartKicker: 'VECCHIO KICKER', readingKicker: 'VECCHIO KICKER', newsKicker: 'VECCHIO KICKER', asideKicker: 'VECCHIO KICKER' },
  title: `Titolo mensile <script>alert(1)</script> ${template}`,
  label: 'Bitcoin · analisi mensile',
  pair: 'BTC/USDT',
  asOf: '2026-10-01 00:00 UTC',
  generatedAt: '2026-11-01T00:20:00Z',
  lastBarClosed: true,
  price: 77582,
  changePct: -7.2,
  trend: { ema20: 76000, ema50: 72000, ema200: 65700, adx: 24.3 },
  momentum: { rsi: 50.3, macdHist: -120 },
  volumeVsSma20: 1.0,
  atrPct: 26.8,
  support: 64442,
  resistance: 109588,
  levels: {
    supports: [{ price: 64442, low: 63000, high: 65500 }, { price: 48210, low: 48210, high: 48210 }],
    resistances: [{ price: 109588, low: 107000, high: 111200 }]
  },
  cycle: { asOf: '2026-11-01 00:00 UTC', wma200: 68100, priceTo200wMA: 1.14, athClose: 124659, daysSinceHalving: 925, halvingProgressPct: 64.0 },
  sources: [{ name: 'Binance', attribution: 'Binance Spot', terms: 'https://www.binance.com/en/terms' }],
  chart: `assets/${id}-chart.html`,
  cycleChart: `assets/${id}-cycle.html`,
  candles: [[1759276800, 83600], [1761955200, 77582]],
  reading: {
    intro: 'Introduzione mensile di prova sicura.',
    sections: [
      { title: 'Cosa è successo', body: 'Primo paragrafo <img src=x onerror=alert(2)>.\n\nSecondo paragrafo.' },
      { title: 'Dove siamo nel lungo periodo', body: 'Testo di prova due.' },
      { title: 'Cosa osservare', body: 'Testo di prova tre.' }
    ],
    newsBlock: {
      title: 'Timeline del mese',
      intro: 'Solo contesto.',
      view: 'timeline',
      items: [
        { title: 'ETF afflussi', summary: 'Afflussi netti positivi.', category: 'Mercati & ETF', categoryKey: 'mercati', source: 'The Block', date: '2026-10-19', window: 'domenica', url: 'https://www.theblock.co/test' },
        { title: 'Link non sicuro', summary: 'Va escluso.', category: 'Contesto', categoryKey: 'contesto', source: 'X', date: '2026-10-19', url: 'http://insecure.example/x' }
      ]
    },
    glossary: [{ term: 'Candela', meaning: 'Riassume il mese.' }]
  },
  onchain: {
    title: 'Cosa è successo nella rete',
    body: 'Prima frase sulla rete <b>.\n\nSeconda frase sulla rete.',
    metrics: [['Blocchi minati', '4.476'], ['Commissioni <i>', '98,41 BTC']]
  }
});

const all = TEMPLATES.map(tpl => sampleArticle(`btc-1mo-${tpl}`, tpl));

const signatures = {
  editorial: 'class="metrics"',
  briefing: 'briefing-deck',
  dossier: 'dossier-highlights',
  levels: 'levels-corridor'
};

const visibleText = html => html.replace(/<head>[\s\S]*?<\/head>/, ' ').replace(/<details[\s\S]*?<\/details>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

function assertReadableOrder(html, template) {
  const order = ['id="article-title"', 'id="article-intro"', 'id="article-sections"', 'id="price-chart"', 'id="network-table"', 'id="indicator-table"', 'id="level-table"', 'id="cycle-table"', 'id="news-title"', 'id="archive-title"'];
  const positions = order.map(marker => html.indexOf(marker));
  assert.ok(positions.every(position => position >= 0), `blocco mancante in ${template}: ${order[positions.indexOf(-1)]}`);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), `ordine dei blocchi errato in ${template}`);
}

function assertPlainLabels(html, template) {
  const text = visibleText(html);
  assert.doesNotMatch(text, /\b\d{2} \//, `numerazione "NN /" in ${template}`);
  assert.doesNotMatch(html, /card-num|section-index|VECCHIO KICKER/, `kicker o numeri decorativi in ${template}`);
  assert.doesNotMatch(text, /snapshot|\bbarr[ae]\b|power law|S1 \/ R1|1M ·|\bUTC\b|\d{4}-\d{2}-\d{2}/i, `etichetta tecnica visibile in ${template}`);
  assert.ok(text.includes('Dati di ottobre 2026'), `mese analizzato mancante in ${template}`);
  assert.equal(text.split('consiglio di investimento').length - 1, 1, `avvertenza non unica in ${template}`);
}

function assertTechnicalTable(html, template) {
  const details = html.match(/<details class="tech-details"([^>]*)>([\s\S]*?)<\/details>/);
  assert.ok(details, `dati tecnici mancanti in ${template}`);
  assert.doesNotMatch(details[1], /\bopen\b/, `dati tecnici aperti in ${template}`);
  assert.match(details[2], /<table[^>]*>[\s\S]*<th scope="row">/, `tabella non accessibile in ${template}`);
  for (const indicator of ['RSI (14)', 'EMA 20', 'EMA 50', 'EMA 200', 'ADX', 'MACD', 'Volume', 'Oscillazioni (ATR)', 'Media a 200 settimane', 'Distanza dal record', 'Giorni dall&#39;ultimo halving']) {
    assert.ok(details[2].includes(indicator), `${indicator} mancante in ${template}`);
  }
}

// News may name Pro products or Lightning; the site's own words must not.
const withoutNews = html => html.replace(/<section class="news-section"[\s\S]*?<\/section>/g, ' ');
const RETIRED_READING = /\bPro\b|paywall|Lightning|Principiante|proSealed|onchainSealed|reading-mode|qrcode|\/api\//i;

for (const art of all) {
  const html = renderArticlePage(art, all);
  assert.ok(html.includes(`data-template="${art.template}"`), `template mancante: ${art.template}`);
  assert.ok(html.includes(`data-article-id="${art.id}"`), `id mancante: ${art.id}`);
  assert.ok(html.includes(signatures[art.template]), `struttura specifica mancante per ${art.template}`);
  assert.ok(!html.includes('<script>alert(1)</script>'), 'escape HTML fallito');
  assert.doesNotMatch(withoutNews(html), RETIRED_READING, `lettura Pro ancora citata in ${art.template}`);
  assert.doesNotMatch(html.replace(/<button class="theme-toggle"[^>]*>/, ''), /<button/, `comando senza funzione in ${art.template}`);
  assert.ok(!html.includes('http://insecure.example/x'), 'URL non HTTPS presente nell HTML');
  assert.ok(html.includes('news-timeline'), 'timeline mensile mancante');
  assert.ok(html.includes('news-badge--mercati'), 'badge categoria mancante');
  assert.ok(!html.includes('<img src=x'), 'escape HTML fallito nel corpo delle sezioni');
  assert.match(html, /<h3>Cosa è successo<\/h3><p>Primo paragrafo [^<]*<\/p><p>Secondo paragrafo\.<\/p>/, 'paragrafi non separati');
  assertReadableOrder(html, art.template);
  assertPlainLabels(html, art.template);
  assertTechnicalTable(html, art.template);
}

// Network section and long-term data are optional; levels show their zone and the cycle its own date.
const complete = renderArticlePage(all[0], all);
assert.ok(complete.includes('<p>Prima frase sulla rete &lt;b&gt;.</p><p>Seconda frase sulla rete.</p>'), 'testo della rete non diviso o non protetto');
assert.match(complete, /<th scope="row">Commissioni &lt;i&gt;<\/th><td>98,41 BTC<\/td>/);
assert.ok(complete.includes('Zona da 63.000 a 65.500 USDT.') && complete.includes('Un solo prezzo, senza una fascia attorno.'));
assert.ok(complete.includes('dati aggiornati: 1° novembre 2026'), 'dati di ciclo senza la loro data');
assert.ok(complete.includes('26,8% del prezzo') && complete.includes('>925<') && complete.includes('−37,8%'));
const minimal = renderArticlePage({ ...all[0], onchain: null, cycle: null }, all);
assert.doesNotMatch(minimal, /network-section|cycle-table|undefined|NaN/);

// Empty news block returns empty string.
assert.equal(renderNewsBlockHtml({ items: [] }, 'Notizie'), '');

// The corridor stays inside its track when the price has left the observed range.
const corridorMarker = overrides => renderArticlePage({ ...sampleArticle('btc-1mo-levels', 'levels'), ...overrides }, all).match(/corridor-marker" style="left:([\d.]+)%/)[1];
assert.equal(corridorMarker({ price: 200000 }), '100.0');
assert.equal(corridorMarker({ price: 1000 }), '0.0');

// News: the first three stay visible, the others are in the static HTML inside a closed <details>.
const newsItems = count => Array.from({ length: count }, (_, index) => ({ title: `Notizia ${index + 1}`, source: 'Fonte', date: '2026-10-01', url: `https://example.com/${index + 1}` }));
const manyNews = renderNewsBlockHtml({ items: newsItems(5) }, 'Notizie');
const [visibleNews, moreNews] = manyNews.split('<details class="news-more"><summary>Altre notizie del mese</summary>');
assert.equal(visibleNews.match(/<li /g).length, 3, 'devono essere visibili tre notizie');
assert.equal(moreNews.match(/<li /g).length, 2, 'le altre notizie devono restare nell HTML');
assert.ok(!renderNewsBlockHtml({ items: newsItems(3) }, 'Notizie').includes('<details'), 'dettagli vuoti con tre notizie');
assert.ok(manyNews.includes('>1° ott<'), 'primo giorno del mese senza ordinale');

// Distant levels carry a caution; the corridor draws no conclusion from them.
const CAUTION = 'non indica dove andrà il prezzo';
const countCautions = html => html.split(CAUTION).length - 1;
for (const template of TEMPLATES) {
  const withLevels = levels => renderArticlePage({ ...sampleArticle(`btc-1mo-${template}`, template), price: 100, ...levels }, all);
  assert.equal(countCautions(withLevels({ support: 60, resistance: 140 })), 0, `nota superflua in ${template}`);
  const distant = withLevels({ support: 59, resistance: 141 });
  assert.equal(countCautions(distant), 2, `nota sul livello distante mancante in ${template}`);
  assert.doesNotMatch(distant, /più vicin|primo livello/i);
}

// Number, date and link wording.
const formatted = renderArticlePage({ ...sampleArticle('btc-1mo-levels', 'levels'), momentum: { rsi: 50, macdHist: -3442 } }, all);
assert.ok(formatted.includes('−3.442 USDT'), 'migliaia senza separatore');
assert.ok(formatted.includes('Pubblicata il 1° novembre 2026.'), 'data senza ordinale');
assert.ok(formatted.includes('Apri il grafico tecnico (per esperti)') && formatted.includes('Apri il grafico del ciclo (per esperti)'));

// Home: complete without JavaScript, escaped, and deterministic.
const home = renderHomePage(all);
const homeText = visibleText(home);
assert.equal(home, renderHomePage(structuredClone(all)), 'home non deterministica');
for (const content of ['Introduzione mensile di prova sicura.', 'ottobre 2026', '77.582 USDT', '−7,2%', '64.442 USDT', '109.588 USDT', '4 analisi']) {
  assert.ok(homeText.includes(content), `home statica senza "${content}"`);
}
assert.ok(home.includes(`data-featured-id="${all[0].id}"`) && home.includes(`id="open-featured-link" href="${all[0].page}"`));
for (const article of all) assert.ok(home.includes(`class="archive-card" href="${article.page}"`), `scheda mancante: ${article.id}`);
assert.match(home, /<p class="retired-notice" id="retired-notice" role="status"><\/p>/, 'avviso per i vecchi link mancante');
assert.ok(home.includes('<noscript>') && home.includes('href="llms.txt"'));
assert.ok(!home.includes('<script>alert(1)</script>'), 'escape HTML fallito nella home');
assert.doesNotMatch(home, RETIRED_READING, 'lettura Pro ancora citata nella home');
assert.doesNotMatch(home, /<(h1|dd|p)[^>]*id="(?:article|metric|data)[^"]*"[^>]*><\//, 'campo vuoto nella home');
assert.throws(() => renderHomePage([]), /Nessuna analisi/);

// Verify built pages on disk: strictly monthly (1mo) with distinct templates and one free reading.
const articles = JSON.parse(await readFile(join(dir, 'content/articles.json'), 'utf8'));
const builtTemplates = new Set();
let checkedDisk = 0;
for (const entry of articles) {
  assert.ok(entry.id.startsWith('btc-1mo-'), `trovato articolo non mensile: ${entry.id}`);
  const html = await readFile(join(dir, 'analisi', `${entry.id}.html`), 'utf8').catch(() => null);
  if (!html) continue;
  checkedDisk++;
  assert.ok(html.includes(`data-article-id="${entry.id}"`));
  assert.doesNotMatch(withoutNews(html), RETIRED_READING, `lettura Pro ancora citata in ${entry.id}: esegui build.mjs`);
  const match = html.match(/data-template="([a-z]+)"/);
  assert.ok(match && TEMPLATES.includes(match[1]), `template non valido su disco per ${entry.id}`);
  builtTemplates.add(match[1]);
}
if (checkedDisk === articles.length && articles.length >= 2) {
  assert.ok(builtTemplates.size >= Math.min(articles.length, 3), `template distinti su disco: ${[...builtTemplates].join(', ')}`);
}

const homeOnDisk = await readFile(join(dir, 'index.html'), 'utf8');
assert.match(homeOnDisk, /src="graph-light\.js" defer><\/script>\s*<script src="app\.js" defer>/, 'graph-light.js deve precedere app.js');
assert.match(homeOnDisk, /src="comet-text\.js" defer>/, 'la home deve caricare comet-text.js');
assert.match(homeOnDisk, /<script src="theme\.js"><\/script>\s*<link rel="stylesheet"/, 'il tema va scelto prima degli stili');
assert.match(homeOnDisk, /id="theme-toggle"/, 'la home deve avere il pulsante del tema');
for (const entry of articles) {
  assert.ok(homeOnDisk.includes(`analisi/${entry.id}.html`), `${entry.id} manca nella home: esegui build.mjs`);
}
for (const name of ['index.html', 'data.js', 'llms.txt']) {
  assert.doesNotMatch(await readFile(join(dir, name), 'utf8'), RETIRED_READING, `lettura Pro ancora citata in ${name}: esegui build.mjs`);
}

console.log(`OK: 4 layout HTML mensili verificati (timeline, badge, escape, lettura unica${checkedDisk ? `, ${checkedDisk} pagine su disco con ${builtTemplates.size} layout` : ''})`);
