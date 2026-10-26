// Editorial copy derived only from a btc-ta summary (plus Addr1 digest items for context).
// No live price or forecast is inferred. Angle, title, section order and phrasing vary from
// article to article; every figure is recorded by lib/facts.mjs and checked before returning.
import { createFacts, verifyTokens, collectStrings } from './lib/facts.mjs';
import { stories, glossary } from './lib/stories.mjs';
import { candleWindow, selectNews } from './lib/news.mjs';

const periods = {
  '1w': {
    adj: 'settimanale', bar: 'settimanale', bars: 'barre settimanali', pl: 'settimane', unit: 'singole settimane', label: 'settimanale',
    the: 'la settimana', Cap: 'La settimana', a: 'una settimana', in: 'nella settimana', of: 'della settimana', prev: 'la settimana precedente', toPrev: 'alla settimana precedente',
    count: 208, bigMove: 10, newsMax: 3
  },
  '1mo': {
    adj: 'mensile', bar: 'mensile', bars: 'barre mensili', pl: 'mesi', unit: 'singoli mesi', label: 'mensile',
    the: 'il mese', Cap: 'Il mese', a: 'un mese', in: 'nel mese', of: 'del mese', prev: 'il mese precedente', toPrev: 'al mese precedente',
    count: 120, bigMove: 24, newsMax: 4
  }
};

const stance = bias => ({ bullish: 'prevalentemente positivi', bearish: 'prevalentemente negativi', neutral: 'misti' })[bias] || 'misti';
const biasName = bias => ({ bullish: 'rialzista', bearish: 'ribassista', neutral: 'neutro' })[bias] || 'neutro';
const amountFormat = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const percentShort = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function hash(text) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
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

function longTerm(ctx, usedKeys) {
  const { s, f, p, q, px, pick, rng, ath, ref, note } = ctx;
  const c = s.cycle;
  const multiple = s.price.last / s.price.rangeLow;
  const gap = (ref / ath - 1) * 100;
  const facets = {
    minimum: {
      b: `Nelle ${f.int(s.meta.bars)} ${p.bars} del report il prezzo è passato da un minimo di ${q(s.price.rangeLow)} a ${px}: circa ${f.times(multiple)} il minimo della serie.`,
      p: `Minimo della serie ${q(s.price.rangeLow)}, prezzo attuale circa ${f.times(multiple)} quel minimo su ${f.int(s.meta.bars)} barre ${s.meta.timeframe}.`
    },
    drawdown: {
      b: gap > -0.1
        ? `Il prezzo è sui massimi della serie (${q(ath)}): è il momento in cui è più utile ricordare che il percorso non è mai stato lineare.`
        : `Il percorso non è stato lineare: oggi il prezzo è ancora ${f.abs(gap)} sotto la chiusura più alta della serie (${q(ath)}).`,
      p: `Drawdown dal massimo di chiusura (${q(ath)}): ${f.pct(gap)}.`
    }
  };
  if (c) {
    facets.halving = {
      b: `L'ultimo halving, il dimezzamento dei nuovi bitcoin emessi, risale al ${f.date(c.halving.last)}: da allora sono passati ${f.int(c.halving.daysSince)} giorni, circa il ${f.abs(c.halving.cycleProgressPct)} del ciclo stimato.`,
      p: `Halving ${f.date(c.halving.last)}, ${f.int(c.halving.daysSince)} giorni fa (${f.abs(c.halving.cycleProgressPct)} del ciclo stimato; prossimo stimato ${f.date(c.halving.nextEstimate)}).`
    };
    facets.wma = {
      b: `La media delle ultime ${f.int(200)} settimane, una linea che riassume circa quattro anni di prezzi, è a ${q(c.wma200)} ed è cresciuta del ${f.abs(c.wma200GrowthMoMPct)} nell'ultimo mese; il prezzo è ${f.n2(c.priceTo200wMA)} volte quella media.`,
      p: `200WMA ${q(c.wma200)} (${f.pct(c.wma200GrowthMoMPct)} m/m), prezzo/200WMA ${f.n2(c.priceTo200wMA)}; Mayer Multiple ${f.n2(c.mayerMultiple)}. Power law: fair value ${q(c.powerLaw.fairValue)}, residuo al ${f.n1(c.powerLaw.residualPercentile)}° percentile (${c.powerLaw.band}).`
    };
  }
  const covered = new Set([usedKeys.has('cycle_value') ? 'wma' : null, usedKeys.has('ath_gap') ? 'drawdown' : null].filter(Boolean));
  const keys = Object.keys(facets).filter(key => !covered.has(key));
  const chosen = ['minimum', ...keys.filter(key => key !== 'minimum').sort(() => rng() - 0.5).slice(0, 2)];
  const scarcity = pick([
    'Bitcoin ha un\'offerta massima fissata dal protocollo e un\'emissione di nuove monete che si dimezza circa ogni quattro anni: per questo molti lo considerano una riserva di valore, cioè un modo per conservare risparmi su orizzonti lunghi.',
    'La scarsità è la ragione per cui Bitcoin viene osservato come riserva di valore: l\'offerta massima è fissata dal protocollo e l\'emissione di nuove monete si dimezza circa ogni quattro anni.',
    'Chi guarda Bitcoin sul lungo periodo parte da una caratteristica del protocollo: nessuno può creare più monete di quante ne preveda, e le nuove emissioni diminuiscono nel tempo.'
  ]);
  const cycleUsed = chosen.some(key => key !== 'minimum' && (key !== 'drawdown' || c));
  const closing = pick([
    `Per questo il suo valore si giudica su anni, non su ${p.unit}: i dati passati non garantiscono i risultati futuri.`,
    `Un orizzonte di anni, quindi, non di ${p.unit}: le oscillazioni lungo il percorso restano ampie e il passato non garantisce il futuro.`,
    `Il lungo periodo dà il contesto, ma non elimina la volatilità: ${p.unit} possono essere molto diverse dalla tendenza generale.`
  ]);
  return {
    keys: chosen,
    beginner: {
      title: pick(['Bitcoin come riserva di valore', 'Oltre la candela: lo sguardo lungo', 'Perché si guarda Bitcoin sugli anni', 'Il contesto di lungo periodo']),
      body: `${scarcity} ${chosen.map(key => facets[key].b).join(' ')}${cycleUsed ? note : ''} ${closing}`
    },
    pro: {
      title: pick(['Orizzonte lungo', 'Contesto di lungo periodo', 'Scarsità e ciclo']),
      body: `${chosen.map(key => facets[key].p).join(' ')}${cycleUsed ? note : ''} Metriche descrittive di ciclo e di scarsità, non segnali di timing.`
    }
  };
}

function levels(ctx) {
  const { f, p, q, px, pick, support, resistance, supDist, resDist } = ctx;
  return {
    beginner: {
      title: pick(['Le zone da osservare', 'Dove si decide la lettura', 'Cosa può cambiare il quadro', 'Supporti e resistenze in sintesi']),
      body: pick([
        `Il supporto più vicino è ${q(support)}, ${f.abs(supDist)} sotto il prezzo: una zona dove in passato il prezzo ha trovato compratori. La resistenza è ${q(resistance)}, ${f.abs(resDist)} sopra: un'area dove ha incontrato venditori. Se il prezzo supera o perde una zona, è utile attendere la chiusura della candela prima di interpretare il cambiamento.`,
        `Con il prezzo a ${px}, due livelli fanno da cornice: ${q(support)} in basso e ${q(resistance)} in alto. Sono ricavati da reazioni passate, quindi orientano la lettura ma non sono garanzie: una chiusura ${p.adj} oltre uno dei due sarebbe il segnale che il quadro cambia.`,
        `Dove guardare? In basso c'è ${q(support)}, in alto ${q(resistance)}. Finché il prezzo resta in mezzo, la lettura non cambia; oltre uno dei due livelli, con una candela ${p.adj} chiusa, bisognerebbe rivalutarla.`
      ])
    },
    pro: {
      title: pick(['Livelli e condizioni', 'Scenario condizionale']),
      body: pick([
        `Supporto ${q(support)} (${f.pct(-supDist)}); resistenza ${q(resistance)} (${f.pct(resDist)}). Una chiusura sopra la resistenza rafforzerebbe la lettura rialzista, una chiusura sotto il supporto la indebolirebbe. Le zone provengono da pivot storici e non sono obiettivi garantiti.`,
        `Condizioni: close ${p.adj} > ${q(resistance)} rafforza il rialzo; close < ${q(support)} lo indebolisce. Distanze dal prezzo: ${f.pct(resDist)} / ${f.pct(-supDist)}. Livelli da pivot, non target.`
      ])
    }
  };
}

function newsSection(ctx, items) {
  const { f, p, pick } = ctx;
  const clean = items.map(item => ({
    title: f.raw(item.title),
    text: f.raw(item.text),
    url: item.url,
    source: f.raw(item.source),
    date: f.raw(item.date)
  }));
  return {
    beginner: {
      title: pick(['Nel frattempo, nelle notizie', 'Cosa è successo fuori dal grafico', `Le notizie ${p.of}`, 'Il contesto dai digest OnlySats']),
      body: pick([
        `I digest OnlySats di ${p.the} hanno raccontato questi fatti. Sono accostati ai numeri solo come contesto: il grafico non dimostra che ne siano la causa.`,
        `Mentre la candela si formava, queste sono state alcune notizie riprese dai digest. Si leggono insieme ai dati, senza attribuire al prezzo un motivo preciso.`,
        `Accanto ai numeri, ${p.the} è stata segnata da questi fatti raccontati nei digest. Il legame con il prezzo non è dimostrato: sono contesto.`
      ]),
      news: clean
    },
    pro: {
      title: pick(['Contesto dai digest', 'Notizie della finestra']),
      body: `Voci dai digest OnlySats pubblicati durante la barra (${f.int(clean.length)}). Contesto informativo: nessun nesso causale con il prezzo è dimostrato dai dati.`,
      news: clean.map(({ text, ...item }) => item)
    }
  };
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
  if (!Number.isFinite(support) || !Number.isFinite(resistance) || support >= s.price.last || resistance <= s.price.last) {
    throw new Error('Supporto o resistenza principale non valido nel report.');
  }
  if (!Number.isFinite(s.trend.ema20) || !Number.isFinite(s.momentum.rsi) || !Number.isFinite(s.momentum.macdHist)) {
    throw new Error('Indicatori principali non disponibili nel report.');
  }

  const history = options.history || [];
  const digests = options.news || [];
  const f = createFacts();
  for (const constant of [1, 2, 20, 50, 200]) f.int(constant);
  const rng = seeded(hash(paths.id));
  const pick = list => list[Math.floor(rng() * list.length)];
  const quote = s.meta.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const q = value => `${f.int(value)} ${quote}`;
  const snapshot = f.raw(s.meta.asOfIso);
  const px = q(s.price.last);
  const ath = s.cycle?.athClose ?? s.price.rangeHigh;
  // Cycle metrics come from the latest daily data at generation time, which can differ from the candle close.
  const ref = s.cycle?.price ?? s.price.last;
  const stale = Boolean(s.cycle) && Math.abs(ref / s.price.last - 1) > 0.005;
  const note = stale ? ` Le metriche di ciclo sono calcolate al ${f.date(s.cycle.asOf)}, con il prezzo a ${q(ref)}.` : '';
  const ctx = {
    s, f, p, q, px, pick, rng, ath, ref, note, support, resistance,
    up: s.price.changePct >= 0,
    supDist: (1 - support / s.price.last) * 100,
    resDist: (resistance / s.price.last - 1) * 100
  };

  // Rank angles by how notable they are in this report; recent angles of the same timeframe are demoted.
  const recent = history.filter(entry => entry.timeframe === tf || entry.id?.includes(`-${tf}-`)).slice(0, 2).map(entry => entry.style?.angle);
  const ranked = stories
    .map(story => ({ story, score: story.salience(ctx) * (recent.includes(story.key) ? 0.7 : 1) + rng() * 0.1 }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score);
  const usedTitles = new Set(history.map(entry => entry.title));
  let lead = null;
  for (const { story } of ranked) {
    const built = story.build(ctx);
    const title = pick(built.title);
    if (!usedTitles.has(title)) { lead = { story, built, title }; break; }
  }
  if (!lead) throw new Error('Nessun titolo originale disponibile per questa analisi.');
  const others = ranked.filter(item => item.story !== lead.story).slice(0, 2).map(item => ({ story: item.story, built: item.story.build(ctx) }));
  const chosen = [lead, ...others];
  const usedKeys = new Set(chosen.map(item => item.story.key));

  const horizon = longTerm(ctx, usedKeys);
  const zones = levels(ctx);
  const window = candleWindow(s.meta.asOf, tf);
  const newsItems = selectNews(digests, window, rng, p.newsMax);
  const news = newsItems.length ? newsSection(ctx, newsItems) : null;

  const layouts = [
    ['s1', 's2', 's3', 'levels', 'news'],
    ['s1', 'levels', 's2', 'news', 's3'],
    ['s1', 's2', 'news', 'levels', 's3'],
    ['s1', 'news', 's2', 's3', 'levels']
  ];
  const layoutIndex = Math.floor(rng() * layouts.length);
  const parts = { s1: chosen[0], s2: chosen[1], s3: chosen[2], levels: zones, news };
  const section = (mode, key) => {
    const part = parts[key];
    if (!part) return null;
    return key === 'levels' || key === 'news' ? part[mode] : part.built[mode];
  };
  const sections = mode => [
    ...layouts[layoutIndex].map(key => section(mode, key)).filter(Boolean),
    horizon[mode]
  ];

  const change = f.pct(s.price.changePct);
  const leadSentence = lead.built.lead;
  const score = f.int(s.overall.score);
  const beginnerIntro = pick([
    `Questa è la lettura ${p.adj} della candela iniziata il ${snapshot}. ${leadSentence} Alla chiusura Bitcoin valeva ${px} (${change} rispetto ${p.toPrev}). È una fotografia del passato, non un prezzo in tempo reale.`,
    `${leadSentence} ${p.Cap} iniziata il ${snapshot} si è chiusa a ${px}, ${change} sul periodo precedente: ecco cosa raccontano i numeri, passo per passo.`,
    `Candela ${p.adj} chiusa: Bitcoin a ${px} (${change}). ${leadSentence} Qui sotto i numeri spiegati con parole semplici: sono dati già accaduti, non previsioni.`,
    `Cosa è successo a Bitcoin ${p.in} iniziata il ${snapshot}? Ha chiuso a ${px} (${change}). ${leadSentence} È una fotografia del passato, non un prezzo in tempo reale.`
  ]);
  const proIntro = pick([
    `BTC ${tf} a ${px} sulla barra chiusa del ${snapshot}; variazione ${change}. ${leadSentence} Bias aggregato ${biasName(s.overall.bias)} (${score}/${f.int(100)}): punteggio meccanico, da leggere insieme ai singoli blocchi.`,
    `Barra ${tf} del ${snapshot}: close ${px}, ${change}. ${leadSentence} Score aggregato ${score}/${f.int(100)} (${biasName(s.overall.bias)}), descrittivo e non un segnale.`,
    `${leadSentence} Close ${px} (${change}) sulla barra ${tf} del ${snapshot}; bias ${biasName(s.overall.bias)}, ${score}/${f.int(100)}, utile solo come sintesi.`
  ]);

  const terms = [];
  const addTerm = term => { if (glossary[term] && !terms.includes(term)) terms.push(term); };
  for (const item of chosen) for (const term of item.story.glossary) addTerm(term);
  addTerm('Supporto e resistenza');
  if (horizon.keys.includes('halving')) addTerm('Halving');
  addTerm('Riserva di valore');
  const glossaryItems = terms.slice(0, 6).map(term => ({ term, meaning: glossary[term](p.bar) }));

  const article = {
    id: paths.id,
    title: lead.title,
    label: `Bitcoin · analisi ${p.adj}`,
    summary: paths.summary,
    candles: paths.candles,
    chart: paths.chart,
    ...(paths.cycleChart ? { cycleChart: paths.cycleChart } : {}),
    chartBars: p.count,
    style: { angle: lead.story.key, stories: [...usedKeys], layout: layoutIndex, news: newsItems.length },
    beginner: { intro: beginnerIntro, sections: sections('beginner'), glossary: glossaryItems },
    pro: { intro: proIntro, sections: sections('pro') }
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
  const network = `${pick(['Dal nostro nodo Bitcoin Core', 'Letti dal full node di OnlySats', 'Dati verificati dal nostro nodo'])}: ${p.in} sono stati minati ${f.int(blocks.count)} blocchi, dal ${f.int(blocks.first)} al ${f.int(blocks.last)}, contro i ${f.int(blocks.expected)} attesi (uno ogni ${f.n1(blocks.avgIntervalMin)} minuti). Hashrate medio ${f.flex(mining.hashrateEhs)} EH/s${versus(hashChange)}; ${difficulty}.`;

  const pressure = fees.shareOfRevenuePct < 2
    ? pick(['La sicurezza della rete è pagata quasi interamente dalla sovvenzione: lo spazio nei blocchi è poco conteso.', 'Spazio nei blocchi poco conteso: i ricavi dei miner dipendono quasi solo dalle nuove monete.'])
    : fees.shareOfRevenuePct > 10
      ? pick(['Una quota alta: la domanda di spazio nei blocchi pesa in modo visibile sui ricavi dei miner.', 'La competizione per entrare nei blocchi è sostenuta e si vede nei ricavi dei miner.'])
      : 'La domanda di spazio nei blocchi è moderata.';
  const utxo = activity.utxoNetChange >= 0
    ? `il set UTXO è cresciuto di ${f.int(activity.utxoNetChange)} output`
    : `il set UTXO si è ridotto di ${f.int(-activity.utxoNetChange)} output`;
  const usage = `Commissioni totali ${f.n2(fees.totalBtc)} BTC (${f.abs(fees.shareOfRevenuePct)} dei ricavi dei miner, ${f.int(issuance.minerRevenueBtc)} BTC in tutto); fee rate mediano dei blocchi ${f.flex(fees.medianFeerateSatVb)} sat/vB, ${f.flex(fees.p90FeerateSatVb)} al ${f.int(90)}° percentile. ${pressure} Peso medio dei blocchi ${f.abs(activity.avgBlockWeightPct)} del massimo, ${f.int(activity.txs)} transazioni (${f.int(activity.txsPerBlock)} per blocco${txChange == null ? '' : `, ${f.pct(txChange)}`}); ${utxo}.`;

  const scarcity = `${pick(['Emissione', 'Nuove monete'])} ${p.of}: ${f.flex(issuance.subsidyBtc)} BTC, inflazione annualizzata ${f.n2(issuance.annualizedInflationPct)}%. A fine periodo circolavano ${f.int(issuance.supplyEndBtc)} BTC (${f.n2(issuance.maxSupplyPct)}% del massimo di ${f.int(21)} milioni).`;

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
  const s = summary;
  const quote = s.meta.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const sign = s.price.changePct >= 0 ? '+' : '−';
  return `OnlySats Analysis · BTC ${periods[s.meta.timeframe].label}\n${article.title}\nCandela chiusa ${s.meta.asOfIso}: ${amountFormat.format(s.price.last)} ${quote} (${sign}${percentShort.format(Math.abs(s.price.changePct))}%). Segnali ${stance(s.overall.bias)}; RSI ${percentShort.format(s.momentum.rsi)}. Supporto ${amountFormat.format(s.structure.supports[0].price)}, resistenza ${amountFormat.format(s.structure.resistances[0].price)}.\nLettura completa: #${article.id}\nAnalisi informativa, non è consulenza finanziaria.`;
}
