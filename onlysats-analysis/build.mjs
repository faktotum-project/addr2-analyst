import { readFile, writeFile, rename, mkdir, copyFile, readdir, rm } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isEnvelope } from './lib/seal.mjs';
import { TEMPLATES, VOICES, chooseTemplate, buildUiCopy, hash, seeded } from './author.mjs';
import { renderArticlePage } from './lib/render.mjs';
import { renderHomePage } from './lib/home.mjs';
import { SITE_URL, renderLlmsTxt } from './lib/structured-data.mjs';

const siteDir = dirname(fileURLToPath(import.meta.url));
const sourceFile = process.argv[2] ? resolve(process.argv[2]) : join(siteDir, 'content/articles.json');
const source = JSON.parse(await readFile(sourceFile, 'utf8'));
const assetsDir = join(siteDir, 'assets');
const pagesDir = join(siteDir, 'analisi');
await mkdir(assetsDir, { recursive: true });
await mkdir(pagesDir, { recursive: true });

async function writeAtomically(target, content) {
  const temporaryFile = `${target}.tmp`;
  await writeFile(temporaryFile, content);
  await rename(temporaryFile, target);
}

function assertNoSealedContent(html, page) {
  const envelopes = articles.flatMap(article => [article.proSealed, article.onchainSealed]).filter(Boolean);
  if (envelopes.some(envelope => html.includes(envelope.ct))) {
    throw new Error(`Contenuto Pro cifrato inserito per errore nell'HTML di ${page}`);
  }
}

function fallbackAngle(summary) {
  const sup = summary.structure.supports?.[0]?.price;
  const res = summary.structure.resistances?.[0]?.price;
  const px = summary.price.last;
  const supDist = sup ? (1 - sup / px) * 100 : 99;
  const resDist = res ? (res / px - 1) * 100 : 99;
  if (Math.min(supDist, resDist) <= 8) return resDist <= supDist ? 'resistance_near' : 'support_near';
  if (summary.cycle) return 'cycle_value';
  if (Math.abs(summary.momentum.rsi - 50) >= 12) return 'rsi';
  return 'momentum_move';
}

const seen = new Set();
const articles = [];
const assignedHistory = [];

for (const entry of source) {
  if (!/^[a-z0-9-]+$/.test(entry.id) || seen.has(entry.id)) {
    throw new Error(`ID articolo non valido o duplicato: ${entry.id}`);
  }
  seen.add(entry.id);
  if (!entry.beginner?.intro || !entry.beginner?.sections?.length) {
    throw new Error(`Manca il testo beginner per ${entry.id}`);
  }
  // The repository and the site are public: the Pro reading may only be published sealed.
  if (entry.pro) throw new Error(`Lettura Pro in chiaro per ${entry.id}: cifrala con update.mjs prima di pubblicare.`);
  if (!isEnvelope(entry.proSealed)) throw new Error(`Manca la lettura Pro cifrata per ${entry.id}`);
  if (entry.onchainSealed && !isEnvelope(entry.onchainSealed)) throw new Error(`Sezione on-chain cifrata non valida per ${entry.id}`);

  const summary = JSON.parse(await readFile(resolve(siteDir, entry.summary), 'utf8'));
  if (summary.meta?.timeframe !== '1mo') {
    throw new Error(`Timeframe non supportato per ${entry.id}: il blog pubblica solo analisi mensili (1mo).`);
  }
  const allCandles = JSON.parse(await readFile(resolve(siteDir, entry.candles), 'utf8'));
  const latest = allCandles.at(-1);
  if (!latest || latest.time !== summary.meta.asOf || Math.abs(latest.close - summary.price.last) > 0.01) {
    throw new Error(`Candele e riepilogo non corrispondono per ${entry.id}`);
  }
  const candles = allCandles.slice(-entry.chartBars).map(({ time, close }) => [time, close]);
  if (candles.length < 2 || !summary.meta?.asOfIso || !summary.structure?.supports?.length || !summary.structure?.resistances?.length) {
    throw new Error(`Dati insufficienti per ${entry.id}`);
  }

  const chartFile = `${entry.id}-chart.html`;
  const chartSource = resolve(siteDir, entry.chart);
  const chartTarget = join(assetsDir, chartFile);
  if (chartSource !== chartTarget) await copyFile(chartSource, chartTarget);
  let cycleChart = null;
  if (entry.cycleChart) {
    cycleChart = `${entry.id}-cycle.html`;
    const cycleSource = resolve(siteDir, entry.cycleChart);
    const cycleTarget = join(assetsDir, cycleChart);
    if (cycleSource !== cycleTarget) await copyFile(cycleSource, cycleTarget);
  }

  const sources = Object.values(summary.meta.sources)
    .filter(Boolean)
    .filter((item, index, items) => items.findIndex(other => other.name === item.name) === index)
    .map(({ name, attribution, terms }) => ({ name, attribution, terms }));

  const rng = seeded(hash(entry.id));
  const template = TEMPLATES.includes(entry.style?.template)
    ? entry.style.template
    : chooseTemplate(summary.meta.timeframe, entry.style?.angle || fallbackAngle(summary), assignedHistory, rng);
  const voice = VOICES.includes(entry.style?.voice)
    ? entry.style.voice
    : VOICES[assignedHistory.length % VOICES.length];
  const uiCopy = entry.uiCopy || buildUiCopy(template, voice, summary.meta.timeframe, entry.id);
  const newsView = entry.style?.newsView || (summary.meta.timeframe === '1mo' ? 'timeline' : 'cards');

  const cycle = summary.cycle ? {
    asOf: summary.cycle.asOf,
    wma200: summary.cycle.wma200,
    priceTo200wMA: summary.cycle.priceTo200wMA,
    athClose: summary.cycle.athClose,
    mayerMultiple: summary.cycle.mayerMultiple,
    halvingProgressPct: summary.cycle.halving?.cycleProgressPct ?? null,
    powerLawBand: summary.cycle.powerLaw?.band ?? null
  } : null;

  const built = {
    id: entry.id,
    page: `analisi/${entry.id}.html`,
    template,
    voice,
    newsView,
    uiCopy,
    title: entry.title,
    label: entry.label,
    pair: summary.meta.pair,
    timeframe: summary.meta.timeframe,
    asOf: summary.meta.asOfIso,
    generatedAt: summary.meta.generatedAt,
    lastBarClosed: summary.meta.lastBarClosed,
    bars: summary.meta.bars,
    price: summary.price.last,
    changePct: summary.price.changePct,
    rangeLow: summary.price.rangeLow,
    rangeHigh: summary.price.rangeHigh,
    trend: {
      ema20: summary.trend.ema20,
      ema50: summary.trend.ema50,
      ema200: summary.trend.ema200,
      adx: summary.trend.adx
    },
    momentum: {
      rsi: summary.momentum.rsi,
      macdHist: summary.momentum.macdHist,
      macdHistSlope: summary.momentum.macdHistSlope
    },
    volumeVsSma20: summary.volume.vsSma20,
    support: summary.structure.supports[0].price,
    resistance: summary.structure.resistances[0].price,
    cycle,
    overall: summary.overall,
    sentiment: summary.sentiment,
    sources,
    chart: `assets/${chartFile}`,
    cycleChart: cycleChart ? `assets/${cycleChart}` : null,
    candles,
    beginner: entry.beginner,
    proSealed: entry.proSealed,
    onchainSealed: entry.onchainSealed ?? null
  };

  articles.push(built);
  assignedHistory.unshift({ id: built.id, style: { template, voice } });
}

// Sort newest first for consistent navigation across all generated pages.
const marketTime = article => Date.parse(article.asOf.replace(' UTC', 'Z').replace(' ', 'T'));
const ordered = [...articles].sort((a, b) => marketTime(b) - marketTime(a));

const homeHtml = renderHomePage(ordered);
assertNoSealedContent(homeHtml, 'index.html');

await writeAtomically(join(siteDir, 'data.js'), `window.ONLYSATS_ARTICLES = ${JSON.stringify(ordered)};\n`);
await writeAtomically(join(siteDir, 'llms.txt'), renderLlmsTxt(ordered, SITE_URL));

const expectedFiles = new Set();
for (const article of ordered) {
  const html = renderArticlePage(article, ordered);
  assertNoSealedContent(html, article.id);
  const fileName = `${article.id}.html`;
  expectedFiles.add(fileName);
  await writeAtomically(join(pagesDir, fileName), html);
}
await writeAtomically(join(siteDir, 'index.html'), homeHtml);

for (const existing of await readdir(pagesDir)) {
  if (existing.endsWith('.html') && !expectedFiles.has(existing)) {
    await rm(join(pagesDir, existing), { force: true });
  }
}

console.log(`Pubblicate ${ordered.length} analisi in onlysats-analysis/data.js, onlysats-analysis/analisi/ e onlysats-analysis/index.html`);
