// Published analyses: joins the texts in content/articles.json with the report each one was written from.
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { TEMPLATES } from '../author.mjs';

const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const openingTime = article => Date.parse(article.asOf.replace(' UTC', 'Z').replace(' ', 'T'));

function assertValidEntry(entry) {
  if (!/^[a-z0-9-]+$/.test(entry.id)) throw new Error(`ID articolo non valido: ${entry.id}`);
  if (!entry.reading?.intro || !entry.reading.sections?.length) throw new Error(`Manca la lettura di ${entry.id}`);
  if (!TEMPLATES.includes(entry.style?.template)) throw new Error(`Layout non valido per ${entry.id}`);
  if (!entry.uiCopy) throw new Error(`Mancano i testi fissi di ${entry.id}`);
}

function assertValidReport(id, summary, candles) {
  if (summary.meta?.timeframe !== '1mo') {
    throw new Error(`Timeframe non supportato per ${id}: il blog pubblica solo analisi mensili (1mo).`);
  }
  const latest = candles.at(-1);
  if (!latest || latest.time !== summary.meta.asOf || Math.abs(latest.close - summary.price.last) > 0.01) {
    throw new Error(`Candele e riepilogo non corrispondono per ${id}`);
  }
  if (candles.length < 2 || !summary.meta.asOfIso || !summary.structure?.supports?.length || !summary.structure?.resistances?.length) {
    throw new Error(`Dati insufficienti per ${id}`);
  }
}

const pickLevel = ({ price, low, high }) => ({ price, low, high });

function pickCycle(cycle) {
  if (!cycle) return null;
  return {
    asOf: cycle.asOf,
    wma200: cycle.wma200,
    priceTo200wMA: cycle.priceTo200wMA,
    athClose: cycle.athClose,
    daysSinceHalving: cycle.halving?.daysSince ?? null,
    halvingProgressPct: cycle.halving?.cycleProgressPct ?? null
  };
}

function uniqueSources(sources) {
  return Object.values(sources)
    .filter(Boolean)
    .filter((source, index, all) => all.findIndex(other => other.name === source.name) === index)
    .map(({ name, attribution, terms }) => ({ name, attribution, terms }));
}

function joinReport(entry, summary, candles) {
  const { meta, price, trend, momentum, structure } = summary;
  return {
    id: entry.id,
    page: `analisi/${entry.id}.html`,
    template: entry.style.template,
    uiCopy: entry.uiCopy,
    title: entry.title,
    label: entry.label,
    pair: meta.pair,
    asOf: meta.asOfIso,
    generatedAt: meta.generatedAt,
    lastBarClosed: meta.lastBarClosed,
    price: price.last,
    changePct: price.changePct,
    trend: { ema20: trend.ema20, ema50: trend.ema50, ema200: trend.ema200, adx: trend.adx },
    momentum: { rsi: momentum.rsi, macdHist: momentum.macdHist },
    volumeVsSma20: summary.volume.vsSma20,
    atrPct: summary.volatility.atrPct,
    support: structure.supports[0].price,
    resistance: structure.resistances[0].price,
    levels: { supports: structure.supports.map(pickLevel), resistances: structure.resistances.map(pickLevel) },
    cycle: pickCycle(summary.cycle),
    sources: uniqueSources(meta.sources),
    chart: `assets/${entry.id}-chart.html`,
    cycleChart: entry.cycleChart ? `assets/${entry.id}-cycle.html` : null,
    candles: candles.slice(-entry.chartBars).map(({ time, close }) => [time, close]),
    reading: entry.reading,
    onchain: entry.onchain ?? null
  };
}

async function buildArticle(entry, siteDir) {
  assertValidEntry(entry);
  const [summary, candles] = await Promise.all([entry.summary, entry.candles].map(path => readJson(resolve(siteDir, path))));
  assertValidReport(entry.id, summary, candles);
  return joinReport(entry, summary, candles);
}

export async function loadEntries(siteDir, sourceFile = join(siteDir, 'content/articles.json')) {
  const entries = await readJson(sourceFile);
  const ids = entries.map(entry => entry.id);
  const duplicate = ids.find((id, index) => ids.indexOf(id) !== index);
  if (duplicate) throw new Error(`ID articolo duplicato: ${duplicate}`);
  return entries;
}

export async function buildArticles(entries, siteDir) {
  const articles = await Promise.all(entries.map(entry => buildArticle(entry, siteDir)));
  return articles.sort((a, b) => openingTime(b) - openingTime(a));
}

// The pages already hold every text: the browser needs only the links and what the chart draws.
export function browserData(article) {
  const { id, page, pair, support, resistance, candles, cycle } = article;
  return { id, page, pair, support, resistance, longTermAverage: cycle?.wma200 ?? null, candles };
}
