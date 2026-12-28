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
  uiCopy: buildUiCopy(template, 'cronaca', '1mo', id),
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
      { title: 'Sezione 1', body: 'Testo di prova uno.' },
      { title: 'Sezione 2', body: 'Testo di prova due.' }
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
  assert.ok(html.includes('digest domenica'), 'finestra digest mancante nella timeline');
}

// Empty news block returns empty string.
assert.equal(renderNewsBlockHtml({ items: [] }, '03 / RASSEGNA', 'Notizie'), '');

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
