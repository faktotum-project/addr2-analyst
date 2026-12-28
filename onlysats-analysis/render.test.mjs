// Offline checks for per-article static HTML rendering: node onlysats-analysis/render.test.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { TEMPLATES, buildUiCopy } from './author.mjs';
import { renderArticlePage, renderNewsBlockHtml } from './lib/render.mjs';

const dir = dirname(fileURLToPath(import.meta.url));

const sampleArticle = (id, template) => ({
  id,
  page: `analisi/${id}.html`,
  template,
  voice: 'cronaca',
  newsView: 'timeline',
  uiCopy: { ...buildUiCopy(template, 'cronaca', '1mo', id), chartKicker: 'VECCHIO KICKER', readingKicker: 'VECCHIO KICKER', newsKicker: 'VECCHIO KICKER', asideKicker: 'VECCHIO KICKER' },
  title: `Titolo mensile <script>alert(1)</script> ${template}`,
  label: 'Bitcoin · analisi mensile',
  pair: 'BTC/USDT',
  timeframe: '1mo',
  asOf: '2026-10-01 00:00 UTC',
  generatedAt: '2026-11-01T00:20:00Z',
  lastBarClosed: true,
  bars: 111,
  price: 77582,
  changePct: -7.2,
  rangeLow: 2817,
  rangeHigh: 126200,
  trend: { ema20: 76000, ema50: 72000, ema200: 65700, adx: 24.3 },
  momentum: { rsi: 50.3, macdHist: -120, macdHistSlope: 'in calo' },
  volumeVsSma20: 1.0,
  support: 64442,
  resistance: 109588,
  cycle: { wma200: 68100, priceTo200wMA: 1.14, athClose: 124659, mayerMultiple: 0.87, halvingProgressPct: 64.0, powerLawBand: 'nella fascia centrale' },
  sources: [{ name: 'Binance', attribution: 'Binance Spot', terms: 'https://www.binance.com/en/terms' }],
  chart: `assets/${id}-chart.html`,
  cycleChart: `assets/${id}-cycle.html`,
  candles: [[1759276800, 83600], [1761955200, 77582]],
  beginner: {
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
  proSealed: { v: 1, iv: 'abc', ct: 'SECRET_CIPHERTEXT_MUST_NOT_APPEAR' }
});

const all = TEMPLATES.map(tpl => sampleArticle(`btc-1mo-${tpl}`, tpl));

const signatures = {
  editorial: 'story-head--editorial',
  briefing: 'briefing-deck',
  dossier: 'dossier-highlights',
  levels: 'levels-corridor'
};

const visibleText = html => html.replace(/<head>[\s\S]*?<\/head>/, ' ').replace(/<details[\s\S]*?<\/details>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

function assertReadableOrder(html, template) {
  const order = ['id="article-title"', 'id="article-intro"', 'id="article-sections"', 'id="price-chart"', 'id="indicator-table"', 'id="news-title"', 'id="archive-title"'];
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
  assert.doesNotMatch(details[1], /\bopen\b/, `dati tecnici aperti nella vista Principiante in ${template}`);
  assert.match(details[2], /<table[^>]*>[\s\S]*<th scope="row">/, `tabella non accessibile in ${template}`);
  for (const indicator of ['RSI (14)', 'EMA 20', 'EMA 50', 'EMA 200', 'ADX', 'MACD', 'Volume']) {
    assert.ok(details[2].includes(indicator), `${indicator} mancante in ${template}`);
  }
}

for (const art of all) {
  const html = renderArticlePage(art, all);
  assert.ok(html.includes(`data-template="${art.template}"`), `template mancante: ${art.template}`);
  assert.ok(html.includes(`data-article-id="${art.id}"`), `id mancante: ${art.id}`);
  assert.ok(html.includes(signatures[art.template]), `struttura specifica mancante per ${art.template}`);
  assert.ok(!html.includes('<script>alert(1)</script>'), 'escape HTML fallito');
  assert.ok(!html.includes('SECRET_CIPHERTEXT_MUST_NOT_APPEAR'), 'ciphertext Pro trapelato nell HTML');
  assert.ok(!html.includes('http://insecure.example/x'), 'URL non HTTPS presente nell HTML');
  assert.ok(html.includes('news-timeline'), 'timeline mensile mancante');
  assert.ok(html.includes('news-badge--mercati'), 'badge categoria mancante');
  assert.ok(!html.includes('<img src=x'), 'escape HTML fallito nel corpo delle sezioni');
  assert.match(html, /<h3>Cosa è successo<\/h3><p>Primo paragrafo [^<]*<\/p><p>Secondo paragrafo\.<\/p>/, 'paragrafi non separati');
  assertReadableOrder(html, art.template);
  assertPlainLabels(html, art.template);
  assertTechnicalTable(html, art.template);
}

// Empty news block returns empty string.
assert.equal(renderNewsBlockHtml({ items: [] }, 'Notizie'), '');

// The corridor stays inside its track when the price has left the observed range.
const corridorMarker = overrides => renderArticlePage({ ...sampleArticle('btc-1mo-levels', 'levels'), ...overrides }, all).match(/corridor-marker" style="left:([\d.]+)%/)[1];
assert.equal(corridorMarker({ price: 200000 }), '100.0');
assert.equal(corridorMarker({ price: 1000 }), '0.0');

// Verify built pages on disk: strictly monthly (1mo) with distinct templates and zero Pro leaks.
const articles = JSON.parse(await readFile(join(dir, 'content/articles.json'), 'utf8'));
const builtTemplates = new Set();
let checkedDisk = 0;
for (const entry of articles) {
  assert.ok(entry.id.startsWith('btc-1mo-'), `trovato articolo non mensile: ${entry.id}`);
  const html = await readFile(join(dir, 'analisi', `${entry.id}.html`), 'utf8').catch(() => null);
  if (!html) continue;
  checkedDisk++;
  assert.ok(html.includes(`data-article-id="${entry.id}"`));
  assert.ok(!html.includes(entry.proSealed.ct), `Pro trapelato su disco per ${entry.id}`);
  const match = html.match(/data-template="([a-z]+)"/);
  assert.ok(match && TEMPLATES.includes(match[1]), `template non valido su disco per ${entry.id}`);
  builtTemplates.add(match[1]);
}
if (checkedDisk === articles.length && articles.length >= 2) {
  assert.ok(builtTemplates.size >= Math.min(articles.length, 3), `template distinti su disco: ${[...builtTemplates].join(', ')}`);
}

console.log(`OK: 4 layout HTML mensili verificati (timeline, badge, escape e sicurezza Pro${checkedDisk ? `, ${checkedDisk} pagine su disco con ${builtTemplates.size} layout` : ''})`);
