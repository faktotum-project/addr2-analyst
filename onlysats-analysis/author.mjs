// Editorial copy derived only from a btc-ta summary (plus Addr1 digest items for context).
// No live price or forecast is inferred. Template, voice, angle, title, section order, UI copy
// and phrasing vary from article to article using recent history to avoid repetition; every
// figure is recorded by lib/facts.mjs and verified before returning.
import { createFacts, verifyTokens, collectStrings } from './lib/facts.mjs';
import { stories, glossary } from './lib/stories.mjs';
import { candleWindow, selectNews } from './lib/news.mjs';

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
    adj: 'mensile', bar: 'mensile', bars: 'barre mensili', pl: 'mesi', unit: 'singoli mesi', label: 'mensile',
    the: 'il mese', Cap: 'Il mese', a: 'un mese', in: 'nel mese', of: 'del mese', prev: 'il mese precedente', toPrev: 'al mese precedente',
    count: 120, bigMove: 24, newsMax: 6, newsView: 'timeline'
  }
};

const stance = bias => ({ bullish: 'prevalentemente positivi', bearish: 'prevalentemente negativi', neutral: 'misti' })[bias] || 'misti';
const biasName = bias => ({ bullish: 'rialzista', bearish: 'ribassista', neutral: 'neutro' })[bias] || 'neutro';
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

export function buildUiCopy(template, voice, tf, seed) {
  const rng = seeded(hash(`${seed}:uicopy:${template}:${voice}`));
  const pick = list => list[Math.floor(rng() * list.length)];
  const isMonthly = tf === '1mo';
  const byTemplate = {
    editorial: {
      chartKicker: pick(['IL GRAFICO', 'LA TRAIETTORIA', 'ANDAMENTO CHIUSURE']),
      chartTitle: pick(['Il prezzo nel suo contesto', 'Dove cade la chiusura sul grafico', 'Il percorso delle ultime barre']),
      readingKicker: pick(['LA LETTURA', 'I PUNTI CHIAVE', 'ANALISI']),
      readingTitle: pick(['L\'analisi, passo per passo', 'Cosa raccontano i numeri del periodo', 'Quadro della candela chiusa']),
      asideKicker: pick(['NEL REPORT', 'DATI IN BREVE', 'INDICATORI'])
    },
    briefing: {
      chartKicker: pick(['CRUSCOTTO GRAFICO', 'CURVA E LIVELLI', 'SERIE DEL PREZZO']),
      chartTitle: pick(['Prezzo e indicatori a colpo d\'occhio', 'La serie chiusa e i suoi parametri', 'Quadro tecnico del periodo']),
      readingKicker: pick(['SCHEDE DI LETTURA', 'I BLOCCHI TECNICI', 'DETTAGLIO INDICATORI']),
      readingTitle: pick(['I blocchi dell\'analisi', 'Ogni segnale, letto uno per uno', 'Scheda completa della candela']),
      asideKicker: pick(['PARAMETRI', 'QUADRO INDICATORI', 'VALORI CHIAVE'])
    },
    dossier: {
      chartKicker: pick(['ORIZZONTE STORICO', 'LA SERIE LUNGA', 'GRAFICO DI PERIODO']),
      chartTitle: pick(['Il prezzo sullo sfondo del ciclo', 'La chiusura vista sul medio-lungo periodo', 'Percorso pluriennale e soglie']),
      readingKicker: pick(['CAPITOLI DEL REPORT', 'DOSSIER', 'LETTURA DI FONDO']),
      readingTitle: pick(['I capitoli dell\'analisi', 'Oltre la singola barra', 'Lettura ragionata del periodo']),
      asideKicker: pick(['DATI DI RIFERIMENTO', 'SCHEDA DEL REPORT', 'METRICHE'])
    },
    levels: {
      chartKicker: pick(['MAPPA PREZZO', 'CORRIDOIO E LIVELLI', 'GRAFICO DEI LIVELLI']),
      chartTitle: pick(['Il corridoio tra supporto e resistenza', 'Dove si muove il prezzo tra le soglie', 'Le aree osservate sul grafico']),
      readingKicker: pick(['SCENARI E LETTURA', 'ANALISI DEI LIVELLI', 'NOTE SUL QUADRO']),
      readingTitle: pick(['Come leggere le soglie e il momentum', 'Livelli osservati e contesto tecnico', 'Il quadro attorno al prezzo']),
      asideKicker: pick(['SOGLIE E METRICHE', 'DATI TECNICI', 'NEL REPORT'])
    }
  }[template] || {};

  const glossaryTitle = pick(['Parole da conoscere', 'Glossario essenziale', 'Termini usati qui', 'Piccolo vocabolario']);
  const newsKicker = isMonthly
    ? pick(['CRONOLOGIA DEL MESE', 'TIMELINE NOTIZIE', 'FATTI DEL MESE'])
    : pick(['RASSEGNA SETTIMANALE', 'FUORI DAL GRAFICO', 'DAI DIGEST ONLYSATS']);
  const newsTitle = isMonthly
    ? pick(['I fatti del mese, in ordine di data', 'Timeline dai digest OnlySats', 'Cosa è successo lungo il mese'])
    : pick(['Le notizie della settimana, per tema', 'Rassegna dai digest OnlySats', 'Cosa è accaduto fuori dal grafico']);
  const archiveTitle = pick(['Tutte le analisi', 'Archivio delle uscite', 'Le analisi precedenti']);

  return {
    ...byTemplate,
    glossaryTitle,
    newsKicker,
    newsTitle,
    archiveTitle,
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
    minimum: {
      b: pickFresh('lt:min:b', [
        `Nelle ${f.int(s.meta.bars)} ${p.bars} del report il prezzo è passato da un minimo di ${q(s.price.rangeLow)} a ${px}: circa ${f.times(multiple)} il minimo della serie.`,
        `Allargando la finestra a tutte le ${f.int(s.meta.bars)} ${p.bars} del report, il percorso parte da ${q(s.price.rangeLow)} e arriva a ${px}, cioè circa ${f.times(multiple)} quel minimo.`,
        `Sull'intero arco delle ${f.int(s.meta.bars)} ${p.bars} raccolte nel report, la quota attuale (${px}) vale circa ${f.times(multiple)} il punto più basso di ${q(s.price.rangeLow)}.`
      ]),
      p: pickFresh('lt:min:p', [
        `Minimo della serie ${q(s.price.rangeLow)}, prezzo attuale circa ${f.times(multiple)} quel minimo su ${f.int(s.meta.bars)} barre ${s.meta.timeframe}.`,
        `Su ${f.int(s.meta.bars)} barre ${s.meta.timeframe}, range storico dal minimo ${q(s.price.rangeLow)} al close ${px} (${f.times(multiple)} il minimo).`
      ])
    },
    drawdown: {
      b: gap > -0.1
        ? pickFresh('lt:dd_top:b', [
            `Il prezzo è sui massimi della serie (${q(ath)}): anche nei momenti più forti conviene ricordare che il percorso non è mai stato lineare.`,
            `Siamo a ridosso del record di chiusura (${q(ath)}), dopo una storia segnata comunque da ampie correzioni lungo la strada.`
          ])
        : pickFresh('lt:dd:b', [
            `Il percorso non è stato lineare: oggi il prezzo è ancora ${f.abs(gap)} sotto la chiusura più alta della serie (${q(ath)}).`,
            `Le fasi di ritracciamento restano parte del quadro: rispetto alla chiusura record di ${q(ath)}, oggi lo scarto è del ${f.abs(gap)}.`,
            `La volatilità si vede anche nello scarto dai massimi: Bitcoin resta ${f.abs(gap)} sotto la chiusura più alta registrata (${q(ath)}).`
          ]),
      p: pickFresh('lt:dd:p', [
        `Drawdown dal massimo di chiusura (${q(ath)}): ${f.pct(gap)}.`,
        `Distanza dall'ATH di chiusura (${q(ath)}): ${f.pct(gap)}.`
      ])
    }
  };
  if (c) {
    facets.halving = {
      b: pickFresh('lt:halving:b', [
        `L'ultimo halving, il dimezzamento dei nuovi bitcoin emessi, risale al ${f.date(c.halving.last)}: da allora sono passati ${f.int(c.halving.daysSince)} giorni, circa il ${f.abs(c.halving.cycleProgressPct)} del ciclo stimato.`,
        `Dal dimezzamento dell'emissione del ${f.date(c.halving.last)} sono trascorsi ${f.int(c.halving.daysSince)} giorni, pari a circa il ${f.abs(c.halving.cycleProgressPct)} del ciclo quadriennale stimato.`,
        `L'orologio del protocollo segna ${f.int(c.halving.daysSince)} giorni dall'halving del ${f.date(c.halving.last)}, attorno al ${f.abs(c.halving.cycleProgressPct)} del ciclo stimato.`
      ]),
      p: pickFresh('lt:halving:p', [
        `Halving ${f.date(c.halving.last)}, ${f.int(c.halving.daysSince)} giorni fa (${f.abs(c.halving.cycleProgressPct)} del ciclo stimato; prossimo stimato ${f.date(c.halving.nextEstimate)}).`,
        `Avanzamento ciclo post-halving (${f.date(c.halving.last)}): ${f.int(c.halving.daysSince)} giorni, ${f.abs(c.halving.cycleProgressPct)} del percorso stimato verso ${f.date(c.halving.nextEstimate)}.`
      ])
    };
    facets.wma = {
      b: pickFresh('lt:wma:b', [
        `La media delle ultime ${f.int(200)} settimane, una linea che riassume circa quattro anni di prezzi, è a ${q(c.wma200)} ed è cresciuta del ${f.abs(c.wma200GrowthMoMPct)} nell'ultimo mese; il prezzo è ${f.n2(c.priceTo200wMA)} volte quella media.`,
        `La linea di fondo a ${f.int(200)} settimane passa oggi per ${q(c.wma200)} (+${f.abs(c.wma200GrowthMoMPct)} nel mese), con il prezzo a ${f.n2(c.priceTo200wMA)} volte quel riferimento quadriennale.`,
        `Su circa quattro anni di dati, la media a ${f.int(200)} settimane vale ${q(c.wma200)} (in crescita del ${f.abs(c.wma200GrowthMoMPct)} mese su mese) e Bitcoin tratta a ${f.n2(c.priceTo200wMA)} volte quel valore.`
      ]),
      p: pickFresh('lt:wma:p', [
        `200WMA ${q(c.wma200)} (${f.pct(c.wma200GrowthMoMPct)} m/m), prezzo/200WMA ${f.n2(c.priceTo200wMA)}; Mayer Multiple ${f.n2(c.mayerMultiple)}. Power law: fair value ${q(c.powerLaw.fairValue)}, residuo al ${f.n1(c.powerLaw.residualPercentile)}° percentile (${c.powerLaw.band}).`,
        `Riferimento 200WMA a ${q(c.wma200)} (${f.pct(c.wma200GrowthMoMPct)} m/m, multiplo ${f.n2(c.priceTo200wMA)}×); Mayer Multiple ${f.n2(c.mayerMultiple)}; power law fair value ${q(c.powerLaw.fairValue)}, banda ${c.powerLaw.band} (${f.n1(c.powerLaw.residualPercentile)}° pct).`
      ])
    };
  }
  const covered = new Set([usedKeys.has('cycle_value') ? 'wma' : null, usedKeys.has('ath_gap') ? 'drawdown' : null].filter(Boolean));
  const keys = Object.keys(facets).filter(key => !covered.has(key));
  const chosen = ['minimum', ...keys.filter(key => key !== 'minimum').sort(() => rng() - 0.5).slice(0, 2)];
  const scarcity = pickFresh('lt:scarcity', [
    'Bitcoin ha un\'offerta massima fissata dal protocollo e un\'emissione di nuove monete che si dimezza circa ogni quattro anni: per questo molti lo considerano una riserva di valore, cioè un modo per conservare risparmi su orizzonti lunghi.',
    'La scarsità programmata è la ragione per cui Bitcoin viene osservato come riserva di valore: il tetto di offerta è scritto nel protocollo e l\'emissione si riduce della metà ogni quattro anni circa.',
    'Chi guarda Bitcoin sugli anni parte da una regola semplice del protocollo: l\'offerta ha un limite fisso e i nuovi bitcoin messi in circolazione calano a cadenza quadriennale.',
    'Su un orizzonte pluriennale pesa la politica monetaria immutabile di Bitcoin: quantità massima predefinita ed emissione che si dimezza periodicamente.'
  ]);
  const cycleUsed = chosen.some(key => key !== 'minimum' && (key !== 'drawdown' || c));
  const closing = pickFresh('lt:closing', [
    `Per questo il suo valore si giudica su anni, non su ${p.unit}: i dati passati non garantiscono i risultati futuri.`,
    `Un orizzonte di anni, quindi, invece di ${p.unit}: le oscillazioni lungo il percorso restano ampie e il passato non garantisce il futuro.`,
    `Il lungo periodo dà il contesto, senza eliminare la volatilità: ${p.unit} possono discostarsi molto dalla tendenza di fondo.`,
    `Osservare la serie lunga aiuta a dare proporzione a ${p.unit}, sapendo che la storia non assicura l'andamento futuro.`
  ]);
  return {
    keys: chosen,
    beginner: {
      title: pickFresh('lt:bt', [
        'Bitcoin come riserva di valore',
        'Oltre la candela: lo sguardo lungo',
        'Perché si guarda Bitcoin sugli anni',
        'Il contesto di lungo periodo',
        'Scarsità e orizzonte pluriennale'
      ]),
      body: `${scarcity} ${chosen.map(key => facets[key].b).join(' ')}${cycleUsed ? note : ''} ${closing}`
    },
    pro: {
      title: pickFresh('lt:pt', ['Orizzonte lungo', 'Contesto di lungo periodo', 'Scarsità e ciclo', 'Prospettiva pluriennale']),
      body: `${chosen.map(key => facets[key].p).join(' ')}${cycleUsed ? note : ''} Metriche descrittive di ciclo e di scarsità, non segnali di timing.`
    }
  };
}

function levels(ctx) {
  const { f, p, q, px, pickFresh, support, resistance, supDist, resDist } = ctx;
  return {
    beginner: {
      title: pickFresh('levels:bt', [
        'Le zone da osservare',
        'Dove si decide la lettura',
        'Cosa può cambiare il quadro',
        'Supporti e resistenze in sintesi',
        'I due confini del prezzo'
      ]),
      body: pickFresh('levels:b', [
        `Il supporto più vicino è ${q(support)}, ${f.abs(supDist)} sotto il prezzo: una zona dove in passato il prezzo ha trovato compratori. La resistenza è ${q(resistance)}, ${f.abs(resDist)} sopra: un'area dove ha incontrato venditori. Se il prezzo supera o perde una zona, è utile attendere la chiusura della candela prima di interpretare il cambiamento.`,
        `Con il prezzo a ${px}, due livelli fanno da cornice: ${q(support)} in basso (${f.abs(supDist)} sotto) e ${q(resistance)} in alto (${f.abs(resDist)} sopra). Sono ricavati da reazioni passate, quindi orientano la lettura senza offrire garanzie: una chiusura ${p.adj} oltre uno dei due sarebbe il segnale che il quadro cambia.`,
        `Dove guardare nelle prossime barre? In basso c'è ${q(support)} (${f.abs(supDist)} sotto la chiusura), in alto ${q(resistance)} (${f.abs(resDist)} sopra). Finché il prezzo resta in mezzo, la lettura non cambia; una chiusura ${p.adj} fuori da questo corridoio chiederebbe di rivalutarla.`,
        `Attorno a ${px} il grafico disegna un corridoio chiaro: il pavimento osservato è a ${q(support)} (${f.abs(supDist)} più giù) e il soffitto a ${q(resistance)} (${f.abs(resDist)} più su). Sono zone storiche, utili come bussola finché una candela chiusa non le supera.`
      ])
    },
    pro: {
      title: pickFresh('levels:pt', ['Livelli e condizioni', 'Scenario condizionale', 'Soglie operative di lettura', 'Corridoio S1/R1']),
      body: pickFresh('levels:p', [
        `Supporto ${q(support)} (${f.pct(-supDist)}); resistenza ${q(resistance)} (${f.pct(resDist)}). Una chiusura sopra la resistenza rafforzerebbe la lettura rialzista, una chiusura sotto il supporto la indebolirebbe. Le zone provengono da pivot storici e non sono obiettivi garantiti.`,
        `Condizioni: close ${p.adj} > ${q(resistance)} rafforza il rialzo; close < ${q(support)} lo indebolisce. Distanze dal prezzo: ${f.pct(resDist)} / ${f.pct(-supDist)}. Livelli da pivot, non target.`,
        `Mappa pivot: S1 a ${q(support)} (${f.pct(-supDist)}) e R1 a ${q(resistance)} (${f.pct(resDist)}). Finchè il close ${p.adj} rimane interno alla fascia, lo scenario resta invariato; la rottura confermata in chiusura impone una rivalutazione.`
      ])
    }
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
      title: view === 'timeline'
        ? pickFresh('news:bt:mo', ['Cronologia delle notizie del mese', 'Cosa è successo lungo il mese', 'I fatti del mese dai digest OnlySats'])
        : pickFresh('news:bt:w', ['Nel frattempo, nelle notizie', 'Cosa è successo fuori dal grafico', `Le notizie ${p.of}`, 'Rassegna dai digest OnlySats']),
      intro: pickFresh('news:bi', [
        `I digest OnlySats di ${p.the} hanno raccolto questi fatti, ordinati per tema. Sono affiancati ai numeri solo come contesto: il grafico non dimostra che ne siano la causa.`,
        `Mentre la candela si formava, queste sono state le notizie principali riprese dai digest. Aiutano a inquadrare il periodo, senza attribuire al prezzo un motivo diretto.`,
        `Accanto ai numeri, ${p.the} è stata accompagnata da questi eventi riportati nei digest OnlySats. Restano semplice contesto informativo, distinto dai dati tecnici.`
      ]),
      view,
      items: clean
    },
    pro: {
      title: view === 'timeline'
        ? pickFresh('news:pt:mo', ['Timeline dei digest del mese', 'Contesto mensile per data'])
        : pickFresh('news:pt:w', ['Contesto dai digest', 'Notizie della finestra, per tema', 'Rassegna del periodo']),
      intro: pickFresh('news:pi', [
        `Selezione di ${f.int(clean.length)} voci dai digest OnlySats pubblicati nella finestra della barra. Contesto informativo: nessun nesso causale con il prezzo è dimostrato dai dati.`,
        `${f.int(clean.length)} eventi dai digest OnlySats della barra, raggruppati per ambito. Lettura di contesto, separata dai segnali tecnici.`
      ]),
      view,
      items: clean
    }
  };
}

function buildIntros(ctx, lead, voice) {
  const { s, f, p, px, pickFresh } = ctx;
  const snapshot = f.raw(s.meta.asOfIso);
  const change = f.pct(s.price.changePct);
  const leadSentence = lead.built.lead;
  const score = f.int(s.overall.score);
  const hundred = f.int(100);
  const bias = biasName(s.overall.bias);

  const beginnerByVoice = {
    cronaca: [
      `Questa è la lettura ${p.adj} della candela iniziata il ${snapshot}. ${leadSentence} Alla chiusura Bitcoin valeva ${px} (${change} rispetto ${p.toPrev}). È una fotografia del passato, non un prezzo in tempo reale.`,
      `Candela ${p.adj} chiusa il periodo avviato il ${snapshot}: Bitcoin si ferma a ${px} (${change}). ${leadSentence} Qui sotto trovi i dati spiegati con parole semplici, senza previsioni.`
    ],
    mappa: [
      `A quota ${px} (${change} su ${p.prev}), Bitcoin chiude la barra ${p.adj} iniziata il ${snapshot}. ${leadSentence} Vediamo come si dispongono medie, livelli e momentum su questa fotografia già chiusa.`,
      `La barra ${p.adj} partita il ${snapshot} consegna una chiusura a ${px} (${change}). ${leadSentence} Ogni numero qui sotto descrive ciò che è già avvenuto sul grafico.`
    ],
    contesto: [
      `${leadSentence} ${p.Cap} iniziata il ${snapshot} si è conclusa a ${px}, ${change} sul periodo precedente: ecco cosa raccontano i numeri, passo per passo.`,
      `Cosa è successo a Bitcoin ${p.in} iniziata il ${snapshot}? Ha chiuso a ${px} (${change}). ${leadSentence} È una fotografia datata della barra chiusa, utile per orientarsi con calma.`
    ]
  };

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

  return {
    beginner: pickFresh(`intro:b:${voice}`, beginnerByVoice[voice]),
    pro: pickFresh(`intro:p:${voice}`, proByVoice[voice])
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
  for (const constant of [1, 2, 14, 20, 50, 100, 200]) f.int(constant);
  const rng = seeded(hash(paths.id));
  const pick = list => list[Math.floor(rng() * list.length)];

  const recentHistory = history.slice(0, 3);
  const picks = {};
  const makePicker = target => (slot, list) => {
    const used = new Set(recentHistory.map(entry => entry.style?.picks?.[slot]).filter(v => Number.isInteger(v)));
    const available = list.map((_, idx) => idx).filter(idx => !used.has(idx));
    const pool = available.length ? available : list.map((_, idx) => idx);
    const chosenIndex = pool[Math.floor(rng() * pool.length)];
    target[slot] = chosenIndex;
    return list[chosenIndex];
  };
  const pickFresh = makePicker(picks);

  const quote = s.meta.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const q = value => `${f.int(value)} ${quote}`;
  const px = q(s.price.last);
  const ath = s.cycle?.athClose ?? s.price.rangeHigh;
  // Cycle metrics come from the latest daily data at generation time, which can differ from the candle close.
  const ref = s.cycle?.price ?? s.price.last;
  const stale = Boolean(s.cycle) && Math.abs(ref / s.price.last - 1) > 0.005;
  const note = stale ? ` Le metriche di ciclo sono calcolate al ${f.date(s.cycle.asOf)}, con il prezzo a ${q(ref)}.` : '';
  const ctx = {
    s, f, p, q, px, pick, pickFresh, rng, ath, ref, note, support, resistance,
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
  let lead = null;
  for (const { story } of ranked) {
    const localPicks = {};
    const built = story.build({ ...ctx, pickFresh: makePicker(localPicks) });
    const freshTitles = built.title.filter(candidate => !usedTitles.has(candidate));
    if (freshTitles.length) {
      const title = freshTitles[Math.floor(rng() * freshTitles.length)];
      Object.assign(picks, localPicks);
      lead = { story, built, title };
      break;
    }
  }
  if (!lead) throw new Error('Nessun titolo originale disponibile per questa analisi.');
  const others = ranked.filter(item => item.story !== lead.story).slice(0, 2).map(item => ({ story: item.story, built: item.story.build(ctx) }));
  const chosen = [lead, ...others];
  const usedKeys = new Set(chosen.map(item => item.story.key));

  const template = chooseTemplate(tf, lead.story.key, history, rng);
  const voice = chooseVoice(history, rng);
  const uiCopy = buildUiCopy(template, voice, tf, paths.id);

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
  const parts = { s1: chosen[0], s2: chosen[1], s3: chosen[2], levels: zones };
  const section = (mode, key) => (key === 'levels' ? parts[key][mode] : parts[key].built[mode]);
  const sections = mode => [
    ...sectionOrders[layoutIndex].map(key => section(mode, key)),
    horizon[mode]
  ];

  const intros = buildIntros(ctx, lead, voice);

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
      intro: intros.beginner,
      sections: sections('beginner'),
      ...(news ? { newsBlock: news.beginner } : {}),
      glossary: glossaryItems
    },
    pro: {
      intro: intros.pro,
      sections: sections('pro'),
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
  const s = summary;
  const quote = s.meta.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const sign = s.price.changePct >= 0 ? '+' : '−';
  return `OnlySats Analysis · BTC ${periods[s.meta.timeframe].label}\n${article.title}\nCandela chiusa ${s.meta.asOfIso}: ${amountFormat.format(s.price.last)} ${quote} (${sign}${percentShort.format(Math.abs(s.price.changePct))}%). Segnali ${stance(s.overall.bias)}; RSI ${percentShort.format(s.momentum.rsi)}. Supporto ${amountFormat.format(s.structure.supports[0].price)}, resistenza ${amountFormat.format(s.structure.resistances[0].price)}.\nLettura completa: #${article.id}\nAnalisi informativa, non è consulenza finanziaria.`;
}
