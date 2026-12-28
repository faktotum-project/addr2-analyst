// Editorial copy derived only from a btc-ta summary (plus Addr1 digest items for context).
// No live price or forecast is inferred. Layout, title and phrasing vary from article to article using
// recent history to avoid repetition; the sections of the reading (lib/reading.mjs) and the UI copy stay the same.
// Every figure is recorded by lib/facts.mjs and verified before returning.
import { createFacts, verifyTokens, collectStrings } from './lib/facts.mjs';
import { monthNames, writeNewsIntro, writeReading, writeTitle, zoneOf } from './lib/reading.mjs';
import { candleWindow, selectNews } from './lib/news.mjs';
import { previousPeriodStart } from './lib/onchain.mjs';

export const TEMPLATES = ['editorial', 'briefing', 'dossier', 'levels'];
const TEMPLATE_LABELS = {
  editorial: 'Focus movimento',
  briefing: 'Scheda tecnica',
  dossier: 'Report lungo periodo',
  levels: 'Mappa dei livelli'
};

const TIMEFRAME = '1mo';
const CHART_BARS = 120;
const MAX_NEWS = 6;
const RECENT_ARTICLES = 3;
const RECENT_LAYOUTS = 2;
// Levels are rounded to the unit in the report, so the average of a zone around the close can land just past it.
const LEVEL_ROUNDING = 1;
const amountFormat = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const percentShort = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const quoteOf = meta => (meta.pair.endsWith('USDT') ? 'USDT' : 'USD');

function hash(text) {
  let h = 2166136261;
  for (const char of String(text)) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chooseTemplate(history = [], rng = () => 0.5) {
  const recent = new Set(history.slice(0, RECENT_LAYOUTS).map(entry => entry.style?.template));
  const fresh = TEMPLATES.filter(template => !recent.has(template));
  return fresh[Math.floor(rng() * fresh.length)];
}

const NEWS_TITLE = 'Le notizie del mese';

export function buildUiCopy(template) {
  return {
    chartTitle: 'Il prezzo mese per mese',
    readingTitle: 'La lettura del mese',
    asideTitle: 'Dati tecnici',
    glossaryTitle: 'Parole usate qui',
    newsTitle: NEWS_TITLE,
    archiveTitle: 'Tutte le analisi',
    templateLabel: TEMPLATE_LABELS[template]
  };
}

function newsBlock(ctx, items) {
  const { f } = ctx;
  return {
    title: NEWS_TITLE,
    intro: writeNewsIntro(ctx),
    view: 'timeline',
    items: items.map(item => ({
      title: f.raw(item.title),
      summary: f.raw(item.summary || item.text),
      category: f.raw(item.category),
      categoryKey: item.categoryKey,
      url: item.url,
      source: f.raw(item.source),
      date: f.raw(item.date),
      ...(item.window ? { window: f.raw(item.window) } : {})
    }))
  };
}

function assertPublishable(s) {
  if (s.meta.timeframe !== TIMEFRAME || !s.meta.lastBarClosed || !Number.isFinite(s.price.last)) {
    throw new Error('Per la pubblicazione automatica serve un report supportato con barra chiusa.');
  }
  const support = s.structure.supports?.[0]?.price;
  const resistance = s.structure.resistances?.[0]?.price;
  if (!Number.isFinite(support) || !Number.isFinite(resistance)
    || support > s.price.last + LEVEL_ROUNDING || resistance < s.price.last - LEVEL_ROUNDING) {
    throw new Error('Supporto o resistenza principale non valido nel report.');
  }
  if (!Number.isFinite(s.trend.ema20) || !Number.isFinite(s.momentum.rsi) || !Number.isFinite(s.momentum.macdHist)) {
    throw new Error('Indicatori principali non disponibili nel report.');
  }
}

// Picks a phrase not used in the same slot by the last articles; falsy phrases do not apply to this month.
function phrasePicker(history, rng) {
  const recent = history.slice(0, RECENT_ARTICLES);
  const picks = {};
  const pickFresh = (slot, phrases) => {
    const used = recent.map(entry => entry.style?.picks?.[slot]).filter(Number.isInteger);
    const applicable = phrases.map((_, index) => index).filter(index => phrases[index]);
    const pool = [used, used.slice(0, 1), []]
      .map(avoided => applicable.filter(index => !avoided.includes(index)))
      .find(candidates => candidates.length);
    picks[slot] = pool[Math.floor(rng() * pool.length)];
    return phrases[picks[slot]];
  };
  return { picks, pickFresh };
}

export function makeArticle(summary, paths, { history = [], news = [], previousSummary = null } = {}) {
  assertPublishable(summary);
  const { meta, price, structure, cycle } = summary;
  if (previousSummary && previousSummary.meta.asOf !== previousPeriodStart(TIMEFRAME, meta.asOf)) {
    throw new Error(`Report precedente non contiguo per ${paths.id}`);
  }
  const f = createFacts();
  const rng = seeded(hash(paths.id));
  const { picks, pickFresh } = phrasePicker(history, rng);
  const [support] = structure.supports;
  const [resistance] = structure.resistances;
  const ctx = {
    s: summary,
    f,
    pickFresh,
    pick: list => list[Math.floor(rng() * list.length)],
    quote: quoteOf(meta),
    ath: cycle?.athClose ?? price.rangeHigh,
    previous: previousSummary,
    zones: { support: zoneOf(support), resistance: zoneOf(resistance) },
    supDist: (1 - support.price / price.last) * 100,
    resDist: (resistance.price / price.last - 1) * 100
  };

  const template = chooseTemplate(history, rng);
  const newsItems = selectNews(news, candleWindow(meta.asOf, TIMEFRAME), rng, MAX_NEWS);
  const article = {
    id: paths.id,
    title: writeTitle(ctx, new Set(history.map(entry => entry.title))),
    label: 'Bitcoin · analisi mensile',
    summary: paths.summary,
    candles: paths.candles,
    chart: paths.chart,
    ...(paths.cycleChart ? { cycleChart: paths.cycleChart } : {}),
    chartBars: CHART_BARS,
    style: { template, picks },
    uiCopy: buildUiCopy(template),
    reading: {
      ...writeReading(ctx),
      ...(newsItems.length ? { newsBlock: newsBlock(ctx, newsItems) } : {})
    }
  };

  const unknown = verifyTokens(collectStrings({ title: article.title, reading: article.reading }), f.used);
  if (unknown.length) {
    throw new Error(`Numeri nel testo che non provengono dal report o dalle notizie (${article.id}): ${unknown.join(', ')}`);
  }
  return article;
}

export function miniSummary(summary, article) {
  const { meta, price } = summary;
  const sign = price.changePct >= 0 ? '+' : '−';
  const { name, year } = monthNames(meta.asOf);
  const [longTermFact] = article.reading.sections[1].body.split(/(?<=[.!?])\s+/);
  return [
    'OnlySats Analysis · Bitcoin, analisi mensile',
    article.title,
    `Chiusura di ${name} ${year}: ${amountFormat.format(price.last)} ${quoteOf(meta)} (${sign}${percentShort.format(Math.abs(price.changePct))}% in un mese).`,
    longTermFact,
    `Lettura completa: #${article.id}`,
    'Analisi informativa, non è consulenza finanziaria.'
  ].join('\n');
}
