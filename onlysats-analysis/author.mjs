// Editorial copy derived only from a btc-ta summary (plus Addr1 digest items for context).
// No live price or forecast is inferred. Template, voice, angle, title and phrasing vary from article
// to article using recent history to avoid repetition, and so does the section order of the Pro reading.
// The Beginner reading (lib/beginner.mjs) and the UI copy keep the same structure every month.
// Every figure is recorded by lib/facts.mjs and verified before returning.
import { createFacts, verifyTokens, collectStrings } from './lib/facts.mjs';
import { stories } from './lib/stories.mjs';
import { beginnerNewsIntro, beginnerTitle, isInside, monthNames, writeBeginnerReading, zoneOf } from './lib/beginner.mjs';
import { candleWindow, selectNews } from './lib/news.mjs';
import { previousPeriodStart } from './lib/onchain.mjs';

export const TEMPLATES = ['editorial', 'briefing', 'dossier', 'levels'];
export const TEMPLATE_LABELS = {
  editorial: 'Focus movimento',
  briefing: 'Scheda tecnica',
  dossier: 'Report lungo periodo',
  levels: 'Mappa dei livelli'
};
export const VOICES = ['cronaca', 'mappa', 'contesto'];

const periods = {
  '1mo': {
    adj: 'mensile', pl: 'mesi', label: 'mensile',
    the: 'il mese', Cap: 'Il mese', in: 'nel mese', of: 'del mese', toPrev: 'al mese precedente',
    count: 120, bigMove: 24, newsMax: 6, newsView: 'timeline'
  }
};

const biasName = bias => ({ bullish: 'rialzista', bearish: 'ribassista', neutral: 'neutro' })[bias] || 'neutro';
// Levels are rounded to the unit in the report, so the average of a zone around the close can land just past it.
const LEVEL_ROUNDING = 1;
const amountFormat = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const percentShort = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function hash(text) {
  let h = 2166136261;
  for (const char of String(text)) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function chooseTemplate(tf, leadAngle, history = [], rng = () => 0.5) {
  let order;
  if (leadAngle === 'cycle_value' || leadAngle === 'ath_gap') {
    order = ['dossier', 'levels', 'editorial', 'briefing'];
  } else if (['resistance_near', 'support_near', 'fibonacci', 'value_area'].includes(leadAngle)) {
    order = ['levels', 'editorial', 'briefing', 'dossier'];
  } else if (['rsi', 'volume', 'volatility', 'trend_strength', 'divergence'].includes(leadAngle)) {
    order = ['briefing', 'levels', 'editorial', 'dossier'];
  } else {
    order = ['editorial', 'briefing', 'levels', 'dossier'];
  }
  const last = history[0]?.style?.template;
  const recentTwo = new Set(history.slice(0, 2).map(entry => entry.style?.template).filter(Boolean));
  const freshTwo = order.filter(tpl => !recentTwo.has(tpl));
  if (freshTwo.length) return freshTwo[0];
  const freshOne = order.filter(tpl => tpl !== last);
  if (freshOne.length) return freshOne[Math.floor(rng() * Math.min(2, freshOne.length))];
  return order[0];
}

function chooseVoice(history, rng) {
  const last = history[0]?.style?.voice;
  const recentTwo = new Set(history.slice(0, 2).map(entry => entry.style?.voice).filter(Boolean));
  const freshTwo = VOICES.filter(v => !recentTwo.has(v));
  if (freshTwo.length) return freshTwo[Math.floor(rng() * freshTwo.length)];
  const freshOne = VOICES.filter(v => v !== last);
  return freshOne[Math.floor(rng() * freshOne.length)];
}

const NEWS_TITLE = 'Le notizie del mese';

export function buildUiCopy(template, voice) {
  return {
    chartTitle: 'Il prezzo mese per mese',
    readingTitle: 'La lettura del mese',
    asideTitle: 'Dati tecnici',
    glossaryTitle: 'Parole usate qui',
    newsTitle: NEWS_TITLE,
    archiveTitle: 'Tutte le analisi',
    templateLabel: TEMPLATE_LABELS[template] || 'Analisi',
    voice
  };
}

function longTerm(ctx, usedKeys) {
  const { s, f, p, q, px, pickFresh, rng, ath, ref, note } = ctx;
  const c = s.cycle;
  const multiple = s.price.last / s.price.rangeLow;
  const gap = (ref / ath - 1) * 100;
  const facets = {
    minimum: pickFresh('lt:min:p', [
      `Minimo della serie ${q(s.price.rangeLow)}, prezzo attuale circa ${f.times(multiple)} quel minimo su ${f.int(s.meta.bars)} barre ${s.meta.timeframe}.`,
      `Su ${f.int(s.meta.bars)} barre ${s.meta.timeframe}, range storico dal minimo ${q(s.price.rangeLow)} al close ${px} (${f.times(multiple)} il minimo).`
    ]),
    drawdown: pickFresh('lt:dd:p', [
      `Drawdown dal massimo di chiusura (${q(ath)}): ${f.pct(gap)}.`,
      `Distanza dall'ATH di chiusura (${q(ath)}): ${f.pct(gap)}.`
    ])
  };
  if (c) {
    facets.halving = pickFresh('lt:halving:p', [
      `Halving ${f.date(c.halving.last)}, ${f.int(c.halving.daysSince)} giorni fa (${f.abs(c.halving.cycleProgressPct)} del ciclo stimato; prossimo stimato ${f.date(c.halving.nextEstimate)}).`,
      `Avanzamento ciclo post-halving (${f.date(c.halving.last)}): ${f.int(c.halving.daysSince)} giorni, ${f.abs(c.halving.cycleProgressPct)} del percorso stimato verso ${f.date(c.halving.nextEstimate)}.`
    ]);
    facets.wma = pickFresh('lt:wma:p', [
      `200WMA ${q(c.wma200)} (${f.pct(c.wma200GrowthMoMPct)} m/m), prezzo/200WMA ${f.n2(c.priceTo200wMA)}; Mayer Multiple ${f.n2(c.mayerMultiple)}. Power law: fair value ${q(c.powerLaw.fairValue)}, residuo al ${f.n1(c.powerLaw.residualPercentile)}° percentile (${c.powerLaw.band}).`,
      `Riferimento 200WMA a ${q(c.wma200)} (${f.pct(c.wma200GrowthMoMPct)} m/m, multiplo ${f.n2(c.priceTo200wMA)}×); Mayer Multiple ${f.n2(c.mayerMultiple)}; power law fair value ${q(c.powerLaw.fairValue)}, banda ${c.powerLaw.band} (${f.n1(c.powerLaw.residualPercentile)}° pct).`
    ]);
  }
  const covered = new Set([usedKeys.has('cycle_value') ? 'wma' : null, usedKeys.has('ath_gap') ? 'drawdown' : null].filter(Boolean));
  const keys = Object.keys(facets).filter(key => !covered.has(key));
  const chosen = ['minimum', ...keys.filter(key => key !== 'minimum').sort(() => rng() - 0.5).slice(0, 2)];
  const cycleUsed = chosen.some(key => key !== 'minimum' && (key !== 'drawdown' || c));
  return {
    title: pickFresh('lt:pt', ['Orizzonte lungo', 'Contesto di lungo periodo', 'Scarsità e ciclo', 'Prospettiva pluriennale']),
    body: `${chosen.map(key => facets[key]).join(' ')}${cycleUsed ? note : ''} Metriche descrittive di ciclo e di scarsità, non segnali di timing.`
  };
}

function levels(ctx) {
  const { s, f, p, q, pickFresh, support, resistance, supDist, resDist, zones } = ctx;
  const floor = q(zones.support.low);
  const ceiling = q(zones.resistance.high);
  const tested = isInside(s.price.last, zones.support) ? 'S1' : isInside(s.price.last, zones.resistance) ? 'R1' : null;
  const position = tested ? ` La chiusura è già dentro la zona ${tested}.` : '';
  return {
    title: pickFresh('levels:pt', ['Livelli e condizioni', 'Scenario condizionale', 'Soglie operative di lettura', 'Corridoio S1/R1']),
    body: pickFresh('levels:p', [
      `Supporto ${q(support)} (${f.pct(-supDist)}); resistenza ${q(resistance)} (${f.pct(resDist)}). Una chiusura sopra ${ceiling}, bordo alto della resistenza, rafforzerebbe la lettura rialzista; una sotto ${floor}, bordo basso del supporto, la indebolirebbe.${position} Le zone provengono da pivot storici e non sono obiettivi garantiti.`,
      `Condizioni: close ${p.adj} > ${ceiling} rafforza il rialzo; close < ${floor} lo indebolisce (bordi esterni di R1 e S1). Medie delle zone: ${q(resistance)} (${f.pct(resDist)}) e ${q(support)} (${f.pct(-supDist)}).${position} Livelli da pivot, non target.`,
      `Mappa pivot: S1 a ${q(support)} (${f.pct(-supDist)}) e R1 a ${q(resistance)} (${f.pct(resDist)}). Finché il close ${p.adj} rimane tra ${floor} e ${ceiling}, lo scenario resta invariato;${position && ` la chiusura è già dentro la zona ${tested};`} la rottura confermata in chiusura impone una rivalutazione.`
    ])
  };
}

function newsBlock(ctx, items) {
  const { f, p, pickFresh } = ctx;
  const clean = items.map(item => ({
    title: f.raw(item.title),
    summary: f.raw(item.summary || item.text),
    category: f.raw(item.category),
    categoryKey: item.categoryKey,
    url: item.url,
    source: f.raw(item.source),
    date: f.raw(item.date),
    ...(item.window ? { window: f.raw(item.window) } : {})
  }));
  const view = p.newsView;
  return {
    beginner: {
      title: NEWS_TITLE,
      intro: beginnerNewsIntro(ctx),
      view,
      items: clean
    },
    pro: {
      title: pickFresh('news:pt:mo', ['Timeline dei digest del mese', 'Contesto mensile per data']),
      intro: pickFresh('news:pi', [
        `Selezione di ${f.int(clean.length)} voci dai digest OnlySats pubblicati nella finestra della barra. Contesto informativo: nessun nesso causale con il prezzo è dimostrato dai dati.`,
        `${f.int(clean.length)} eventi dai digest OnlySats della barra, raggruppati per ambito. Lettura di contesto, separata dai segnali tecnici.`
      ]),
      view,
      items: clean
    }
  };
}

function buildProIntro(ctx, lead, voice) {
  const { s, f, p, px, pickFresh } = ctx;
  const snapshot = f.raw(s.meta.asOfIso);
  const change = f.pct(s.price.changePct);
  const leadSentence = lead.built.lead;
  const score = f.int(s.overall.score);
  const hundred = f.int(100);
  const bias = biasName(s.overall.bias);

  const proByVoice = {
    cronaca: [
      `BTC ${s.meta.timeframe} a ${px} sulla barra chiusa del ${snapshot}; variazione ${change}. ${leadSentence} Bias aggregato ${bias} (${score}/${hundred}): punteggio meccanico da leggere insieme ai singoli blocchi.`,
      `Chiusura ${s.meta.timeframe} (${snapshot}) a ${px}, ${change}. ${leadSentence} Sintesi meccanica ${score}/${hundred} (${bias}), priva di valore predittivo.`
    ],
    mappa: [
      `Barra ${s.meta.timeframe} del ${snapshot}: close ${px}, ${change}. ${leadSentence} Score aggregato ${score}/${hundred} (${bias}), descrittivo e non un segnale operativo.`,
      `Quadro ${s.meta.timeframe} sul close del ${snapshot} a ${px} (${change}). ${leadSentence} Indice aggregato ${bias} a ${score}/${hundred}, da incrociare con struttura e livelli.`
    ],
    contesto: [
      `${leadSentence} Close ${px} (${change}) sulla barra ${s.meta.timeframe} del ${snapshot}; bias ${bias}, ${score}/${hundred}, utile solo come sintesi di periodo.`,
      `Snapshot ${s.meta.timeframe} (${snapshot}): ${px}, ${change}. ${leadSentence} Lettura aggregata ${bias} (${score}/${hundred}) a supporto dell'analisi per componenti.`
    ]
  };

  return pickFresh(`intro:p:${voice}`, proByVoice[voice]);
}

export function makeArticle(summary, paths, options = {}) {
  const s = summary;
  const tf = s.meta.timeframe;
  const p = periods[tf];
  if (!p || !s.meta.lastBarClosed || !Number.isFinite(s.price.last)) {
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

  const previous = options.previousSummary ?? null;
  if (previous && previous.meta.asOf !== previousPeriodStart(tf, s.meta.asOf)) {
    throw new Error(`Report precedente non contiguo per ${paths.id}`);
  }

  const history = options.history || [];
  const digests = options.news || [];
  const f = createFacts();
  for (const constant of [1, 2, 14, 20, 50, 100, 200]) f.int(constant);
  const rng = seeded(hash(paths.id));
  const pick = list => list[Math.floor(rng() * list.length)];

  const recentHistory = history.slice(0, 3);
  const picks = {};
  const pickFresh = (slot, list) => {
    const used = recentHistory.map(entry => entry.style?.picks?.[slot]).filter(v => Number.isInteger(v));
    const applicable = list.map((_, idx) => idx).filter(idx => list[idx]);
    const pool = [used, used.slice(0, 1), []]
      .map(avoided => applicable.filter(idx => !avoided.includes(idx)))
      .find(candidates => candidates.length);
    const chosenIndex = pool[Math.floor(rng() * pool.length)];
    picks[slot] = chosenIndex;
    return list[chosenIndex];
  };

  const quote = s.meta.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const q = value => `${f.int(value)} ${quote}`;
  const px = q(s.price.last);
  const ath = s.cycle?.athClose ?? s.price.rangeHigh;
  // Cycle metrics come from the latest daily data at generation time, which can differ from the candle close.
  const ref = s.cycle?.price ?? s.price.last;
  const stale = Boolean(s.cycle) && Math.abs(ref / s.price.last - 1) > 0.005;
  const note = stale ? ` Le metriche di ciclo sono calcolate al ${f.date(s.cycle.asOf)}, con il prezzo a ${q(ref)}.` : '';
  const ctx = {
    s, f, p, q, px, quote, pick, pickFresh, rng, ath, ref, note, support, resistance, previous,
    zones: { support: zoneOf(s.structure.supports[0]), resistance: zoneOf(s.structure.resistances[0]) },
    up: s.price.changePct >= 0,
    supDist: (1 - support / s.price.last) * 100,
    resDist: (resistance / s.price.last - 1) * 100
  };

  // Rank angles by salience; recent angles of the same timeframe are demoted.
  const recentAngles = history.filter(entry => entry.timeframe === tf || entry.id?.includes(`-${tf}-`)).slice(0, 2).map(entry => entry.style?.angle);
  const ranked = stories
    .map(story => ({ story, score: story.salience(ctx) * (recentAngles.includes(story.key) ? 0.65 : 1) + rng() * 0.12 }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score);
  const usedTitles = new Set(history.map(entry => entry.title));
  const title = beginnerTitle(ctx, usedTitles);
  const chosen = ranked.slice(0, 3).map(({ story }) => ({ story, built: story.build(ctx) }));
  const [lead, second, third] = chosen;
  const usedKeys = new Set(chosen.map(item => item.story.key));

  const template = chooseTemplate(tf, lead.story.key, history, rng);
  const voice = chooseVoice(history, rng);
  const uiCopy = buildUiCopy(template, voice);

  const horizon = longTerm(ctx, usedKeys);
  const zones = levels(ctx);
  const window = candleWindow(s.meta.asOf, tf);
  const newsItems = selectNews(digests, window, rng, p.newsMax);
  const news = newsItems.length ? newsBlock(ctx, newsItems) : null;

  const sectionOrders = [
    ['s1', 's2', 's3', 'levels'],
    ['s1', 'levels', 's2', 's3'],
    ['s1', 's2', 'levels', 's3'],
    ['levels', 's1', 's2', 's3']
  ];
  const usedOrders = new Set(recentHistory.slice(0, 2).map(entry => entry.style?.layout).filter(v => Number.isInteger(v)));
  const availOrders = sectionOrders.map((_, i) => i).filter(i => !usedOrders.has(i));
  const layoutIndex = (availOrders.length ? availOrders : sectionOrders.map((_, i) => i))[Math.floor(rng() * (availOrders.length || sectionOrders.length))];
  const parts = { s1: lead.built.pro, s2: second.built.pro, s3: third.built.pro, levels: zones };
  const proSections = [...sectionOrders[layoutIndex].map(key => parts[key]), horizon];

  const article = {
    id: paths.id,
    title,
    label: `Bitcoin · analisi ${p.adj}`,
    summary: paths.summary,
    candles: paths.candles,
    chart: paths.chart,
    ...(paths.cycleChart ? { cycleChart: paths.cycleChart } : {}),
    chartBars: p.count,
    style: {
      template,
      voice,
      angle: lead.story.key,
      stories: [...usedKeys],
      layout: layoutIndex,
      picks,
      news: newsItems.length,
      newsView: p.newsView
    },
    uiCopy,
    beginner: {
      ...writeBeginnerReading(ctx),
      ...(news ? { newsBlock: news.beginner } : {})
    },
    pro: {
      intro: buildProIntro(ctx, lead, voice),
      sections: proSections,
      ...(news ? { newsBlock: news.pro } : {})
    }
  };

  const unknown = verifyTokens(collectStrings({ title: article.title, beginner: article.beginner, pro: article.pro }), f.used);
  if (unknown.length) {
    throw new Error(`Numeri nel testo che non provengono dal report o dalle notizie (${article.id}): ${unknown.join(', ')}`);
  }
  return article;
}

// Pro-only section from the on-chain aggregates of the candle's period (content/onchain/<id>.json).
// `previous` is the record of the period before, when available, for the period-on-period changes.
export function makeOnchainSection(summary, record, previous, id) {
  const tf = summary.meta.timeframe;
  const p = periods[tf];
  if (record.id !== id || record.timeframe !== tf || Date.parse(record.period.start) !== summary.meta.asOf * 1000) {
    throw new Error(`Dati on-chain non relativi alla candela di ${id}`);
  }
  if (previous && (previous.timeframe !== tf || previous.period.end !== record.period.start)) {
    throw new Error(`Periodo on-chain precedente non contiguo per ${id}`);
  }
  const f = createFacts();
  for (const constant of [21, 90]) f.int(constant);
  const rng = seeded(hash(`${id}:onchain`));
  const pick = list => list[Math.floor(rng() * list.length)];
  const { blocks, mining, activity, fees, issuance } = record;
  const change = (now, before) => (now / before - 1) * 100;
  const hashChange = previous ? change(mining.hashrateEhs, previous.mining.hashrateEhs) : null;
  const txChange = previous ? change(activity.txsPerBlock, previous.activity.txsPerBlock) : null;
  const versus = value => value == null ? '' : ` (${f.pct(value)} rispetto ${p.toPrev})`;

  const difficulty = mining.retargets
    ? `difficoltà ${f.pct(mining.difficultyChangePct)} con ${mining.retargets === 1 ? 'un aggiustamento' : `${f.int(mining.retargets)} aggiustamenti`}`
    : 'difficoltà invariata, nessun aggiustamento nel periodo';
  const network = pick([
    `${pick(['Dal nostro nodo Bitcoin Core', 'Letti dal full node di OnlySats', 'Dati verificati dal nostro nodo'])}: ${p.in} sono stati minati ${f.int(blocks.count)} blocchi, dal ${f.int(blocks.first)} al ${f.int(blocks.last)}, contro i ${f.int(blocks.expected)} attesi (uno ogni ${f.n1(blocks.avgIntervalMin)} minuti). Hashrate medio ${f.flex(mining.hashrateEhs)} EH/s${versus(hashChange)}; ${difficulty}.`,
    `Dal nostro nodo Bitcoin Core risultano ${f.int(blocks.count)} blocchi minati ${p.in} (altezze ${f.int(blocks.first)}–${f.int(blocks.last)}, attesi ${f.int(blocks.expected)}, ritmo medio di ${f.n1(blocks.avgIntervalMin)} minuti). Potenza di calcolo media a ${f.flex(mining.hashrateEhs)} EH/s${versus(hashChange)} e ${difficulty}.`,
    `Sulla blockchain letta dal nostro nodo, ${p.the} conta ${f.int(blocks.count)} blocchi (dal ${f.int(blocks.first)} al ${f.int(blocks.last)}, attesi ${f.int(blocks.expected)}, intervallo medio ${f.n1(blocks.avgIntervalMin)} minuti), con hashrate medio di ${f.flex(mining.hashrateEhs)} EH/s${versus(hashChange)} e ${difficulty}.`
  ]);

  const pressure = fees.shareOfRevenuePct < 2
    ? pick([
        'La sicurezza della rete è pagata quasi interamente dalla sovvenzione: lo spazio nei blocchi è poco conteso.',
        'Spazio nei blocchi poco conteso: i ricavi dei miner dipendono quasi solo dalle nuove monete.'
      ])
    : fees.shareOfRevenuePct > 10
      ? pick([
          'Una quota alta: la domanda di spazio nei blocchi pesa in modo visibile sui ricavi dei miner.',
          'La competizione per entrare nei blocchi è sostenuta e si vede nei ricavi dei miner.'
        ])
      : 'La domanda di spazio nei blocchi è moderata.';
  const utxo = activity.utxoNetChange >= 0
    ? `il set UTXO è cresciuto di ${f.int(activity.utxoNetChange)} output`
    : `il set UTXO si è ridotto di ${f.int(-activity.utxoNetChange)} output`;
  const usage = pick([
    `Commissioni totali ${f.n2(fees.totalBtc)} BTC (${f.abs(fees.shareOfRevenuePct)} dei ricavi dei miner, ${f.int(issuance.minerRevenueBtc)} BTC in tutto); fee rate mediano dei blocchi ${f.flex(fees.medianFeerateSatVb)} sat/vB, ${f.flex(fees.p90FeerateSatVb)} al ${f.int(90)}° percentile. ${pressure} Peso medio dei blocchi ${f.abs(activity.avgBlockWeightPct)} del massimo, ${f.int(activity.txs)} transazioni (${f.int(activity.txsPerBlock)} per blocco${txChange == null ? '' : `, ${f.pct(txChange)}`}); ${utxo}.`,
    `Sul lato dell'utilizzo, i blocchi hanno raggiunto un peso medio del ${f.abs(activity.avgBlockWeightPct)} con ${f.int(activity.txs)} transazioni (${f.int(activity.txsPerBlock)} a blocco${txChange == null ? '' : `, ${f.pct(txChange)}`}) e ${utxo}. Le commissioni sommano ${f.n2(fees.totalBtc)} BTC (${f.abs(fees.shareOfRevenuePct)} dei ${f.int(issuance.minerRevenueBtc)} BTC di ricavi miner), con fee rate mediano di ${f.flex(fees.medianFeerateSatVb)} sat/vB e ${f.flex(fees.p90FeerateSatVb)} al ${f.int(90)}° percentile. ${pressure}`
  ]);

  const scarcity = pick([
    `${pick(['Emissione', 'Nuove monete'])} ${p.of}: ${f.flex(issuance.subsidyBtc)} BTC, inflazione annualizzata ${f.n2(issuance.annualizedInflationPct)}%. A fine periodo circolavano ${f.int(issuance.supplyEndBtc)} BTC (${f.n2(issuance.maxSupplyPct)}% del massimo di ${f.int(21)} milioni).`,
    `Nuova offerta ${p.of} pari a ${f.flex(issuance.subsidyBtc)} BTC (inflazione annua ${f.n2(issuance.annualizedInflationPct)}%), portando il circolante a ${f.int(issuance.supplyEndBtc)} BTC, ovvero il ${f.n2(issuance.maxSupplyPct)}% del tetto di ${f.int(21)} milioni.`
  ]);

  let divergence = '';
  if (hashChange != null) {
    const priceUp = summary.price.changePct >= 0;
    const hashUp = hashChange >= 0;
    divergence = ' ' + (priceUp === hashUp
      ? (priceUp ? 'Prezzo e potenza di calcolo salgono insieme.' : 'Prezzo e potenza di calcolo calano insieme: una fase di pressione sui margini dei miner.')
      : (hashUp ? 'Il prezzo scende mentre la potenza di calcolo cresce: i miner continuano a investire nella rete anche in una fase debole.' : 'Il prezzo sale ma la potenza di calcolo cala: da seguire la redditività dei miner.'));
  }

  const section = {
    title: pick(['On-chain: il polso della rete', 'Cosa dice il nostro full node', 'La rete sotto il prezzo', 'Dati on-chain del periodo']),
    body: `${network} ${usage} ${scarcity}${divergence} Dati descrittivi letti dalla blockchain, non segnali di prezzo.`
  };
  const metrics = [
    ['Hashrate medio', `${f.flex(mining.hashrateEhs)} EH/s`],
    ['Blocchi nel periodo', f.int(blocks.count)],
    ['Fee rate mediano', `${f.flex(fees.medianFeerateSatVb)} sat/vB`],
    ['Fee / ricavi miner', f.abs(fees.shareOfRevenuePct)],
    ['Inflazione annua', `${f.n2(issuance.annualizedInflationPct)}%`]
  ];
  const unknown = verifyTokens(collectStrings({ section, metrics }), f.used);
  if (unknown.length) throw new Error(`Numeri on-chain non registrati (${id}): ${unknown.join(', ')}`);
  return { section, metrics, source: `${record.source.name} (${record.source.node})`, blocks: { first: blocks.first, last: blocks.last } };
}

export function miniSummary(summary, article) {
  const { meta, price } = summary;
  const quote = meta.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const sign = price.changePct >= 0 ? '+' : '−';
  const { name, year } = monthNames(meta.asOf);
  const [longTermFact] = article.beginner.sections[1].body.split(/(?<=[.!?])\s+/);
  return [
    `OnlySats Analysis · Bitcoin, analisi ${periods[meta.timeframe].label}`,
    article.title,
    `Chiusura di ${name} ${year}: ${amountFormat.format(price.last)} ${quote} (${sign}${percentShort.format(Math.abs(price.changePct))}% in un mese).`,
    longTermFact,
    `Lettura completa: #${article.id}`,
    'Analisi informativa, non è consulenza finanziaria.'
  ].join('\n');
}
