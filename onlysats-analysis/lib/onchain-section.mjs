// "Cosa è successo nella rete": plain-language section and table from the on-chain aggregates of a month
// (content/onchain/<id>.json, see lib/onchain.mjs). The text explains, the table carries the exact values.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createFacts, verifyTokens, collectStrings } from './facts.mjs';
import { parsePeriodId, periodId, previousPeriodStart } from './onchain.mjs';
import { capitalize, inMonth, joinParagraphs, joinSentences, monthNames, ofPercent, percentFrom } from './reading.mjs';

const TITLE = 'Cosa è successo nella rete';
const ON_PACE_PCT = 1;
const FAR_FROM_PACE_PCT = 5;
const SAME_POWER_PCT = 2;
const MAX_SUPPLY_MILLIONS = 21;

const roundTo = (value, step) => Math.round(value / step) * step;

function describeBlocks({ record, f, month, choose }) {
  const { count, expected } = record.blocks;
  const gapPct = percentFrom(count, expected);
  const when = inMonth(month.name);
  const amount = Math.abs(gapPct) > FAR_FROM_PACE_PCT ? 'molto' : 'un po\'';
  const pace = Math.abs(gapPct) <= ON_PACE_PCT ? 'quasi al ritmo previsto'
    : `${amount} più ${gapPct > 0 ? 'in fretta' : 'lentamente'} del previsto`;
  return choose([
    `I pagamenti in bitcoin vengono registrati in gruppi chiamati blocchi. La rete punta a crearne in media uno ogni dieci minuti. ${capitalize(when)} sono arrivati ${pace}: ${f.int(count)}, contro i ${f.int(expected)} attesi.`,
    `Un blocco è un gruppo di pagamenti registrati insieme. La rete cerca di aggiungerne uno ogni dieci minuti circa. I blocchi di ${month.name} sono arrivati ${pace}: ne erano attesi ${f.int(expected)} e sono stati ${f.int(count)}.`
  ]);
}

function comparePower({ record, previousRecord, f, month, choose }) {
  if (!previousRecord) return '';
  const changePct = percentFrom(record.mining.hashrateEhs, previousRecord.mining.hashrateEhs);
  if (Math.abs(changePct) < SAME_POWER_PCT) {
    return choose([
      `Quella stimata per ${month.name} è quasi uguale a quella di ${month.previous}.`,
      `Tra ${month.previous} e ${month.name} la sua stima è cambiata poco.`
    ]);
  }
  const verb = changePct > 0 ? 'salita' : 'scesa';
  const size = ofPercent(`${f.int(Math.abs(changePct))}%`);
  return choose([
    `${capitalize(inMonth(month.name))} la sua stima è ${verb} ${size} circa rispetto ${inMonth(month.previous)}.`,
    `Rispetto ${inMonth(month.previous)}, la sua stima di ${month.name} è ${verb} ${size} circa.`
  ]);
}

function describePower(reading) {
  return joinSentences([
    reading.choose([
      'La potenza di calcolo indica quanti tentativi fanno i computer della rete per creare i blocchi. Più è alta, più è difficile riscrivere i pagamenti già registrati.',
      'Per creare un blocco i computer della rete fanno moltissimi tentativi: la loro quantità si chiama potenza di calcolo. Quando è alta, riscrivere i pagamenti già registrati è più difficile.'
    ]),
    comparePower(reading)
  ]);
}

function shareWords(feeSharePct) {
  if (feeSharePct < 5) return 'quasi tutto';
  if (feeSharePct < 25) return 'in gran parte';
  return feeSharePct < 50 ? 'per più di metà' : 'per metà o meno';
}

function describeRevenue({ record, f, month, choose }) {
  const { fees, issuance } = record;
  const newCoins = f.int(roundTo(issuance.subsidyBtc, 100));
  const feeShare = ofPercent(f.abs(fees.shareOfRevenuePct));
  const share = shareWords(fees.shareOfRevenuePct);
  return choose([
    `Chi gestisce questi computer si chiama miner. Riceve i bitcoin appena creati e le commissioni, cioè quanto paga chi invia bitcoin. L'incasso di ${month.name} è arrivato ${share} dai nuovi bitcoin, circa ${newCoins}. La quota delle commissioni è stata ${feeShare}.`,
    `I miner sono le persone e le aziende che gestiscono questi computer. Incassano bitcoin nuovi e le commissioni pagate da chi invia bitcoin. ${capitalize(inMonth(month.name))} l'incasso è venuto ${share} dai bitcoin nuovi, circa ${newCoins}, con una quota di commissioni ${feeShare}.`
  ]);
}

function describeSpace({ record, f, month, choose }) {
  const used = record.activity.avgBlockWeightPct;
  const fullness = used >= 95 ? 'quasi pieni' : used >= 80 ? 'pieni in gran parte' : 'lontani dall\'essere pieni';
  const average = ofPercent(`${f.int(used)}%`);
  return choose([
    `I blocchi di ${month.name} erano ${fullness}, con un'occupazione media ${average}.`,
    `In media i blocchi erano ${fullness}, con un riempimento ${average}.`
  ]);
}

const describeSource = ({ choose }) => choose([
  'I numeri vengono dal nostro nodo Bitcoin, un computer che controlla da solo tutti i pagamenti, e non spiegano i movimenti del prezzo.',
  'Leggiamo questi dati con il nostro nodo, un computer che verifica ogni blocco. Non dicono perché il prezzo si muove.'
]);

function networkMetrics({ record, previousRecord, f, month }) {
  const { blocks, mining, activity, fees, issuance } = record;
  return [
    ['Blocchi creati', `${f.int(blocks.count)} (${f.int(blocks.expected)} attesi)`],
    ['Tempo medio tra due blocchi', `${f.n2(blocks.avgIntervalMin)} minuti`],
    ['Potenza di calcolo stimata', `${f.flex(mining.hashrateEhs)} miliardi di miliardi di tentativi al secondo (EH/s)`],
    previousRecord && [`Potenza di calcolo rispetto ${inMonth(month.previous)}`, f.pct(percentFrom(mining.hashrateEhs, previousRecord.mining.hashrateEhs))],
    ['Difficoltà di creare un blocco, da inizio a fine mese', f.pct(mining.difficultyChangePct)],
    ['Transazioni registrate', f.int(activity.txs)],
    ['Spazio usato nei blocchi, in media', f.abs(activity.avgBlockWeightPct)],
    ['Commissioni totali', `${f.n2(fees.totalBtc)} BTC`],
    ['Commissione tipica per spazio occupato (mediana)', `${f.flex(fees.medianFeerateSatVb)} satoshi per unità di spazio (sat/vB)`],
    ['Quota delle commissioni nell\'incasso dei miner', `${f.n2(fees.shareOfRevenuePct)}%`],
    ['Nuovi bitcoin creati', `${f.flex(issuance.subsidyBtc)} BTC`],
    ['Bitcoin creati finora', `${f.int(issuance.supplyEndBtc)} BTC, il ${f.n2(issuance.maxSupplyPct)}% del massimo di ${f.int(MAX_SUPPLY_MILLIONS)} milioni`]
  ].filter(Boolean);
}

function assertSamePeriod(summary, record, previousRecord, id) {
  const { timeframe, asOf } = summary.meta;
  if (record.id !== id || record.timeframe !== timeframe || Date.parse(record.period.start) !== asOf * 1000) {
    throw new Error(`Dati on-chain non relativi alla candela di ${id}`);
  }
  if (previousRecord && (previousRecord.timeframe !== timeframe || previousRecord.period.end !== record.period.start)) {
    throw new Error(`Periodo on-chain precedente non contiguo per ${id}`);
  }
}

// `previousRecord` is the record of the month before, when available, for the month-on-month change.
export function makeOnchainSection(summary, record, previousRecord, id) {
  assertSamePeriod(summary, record, previousRecord, id);
  const f = createFacts();
  // Two phrasings alternate by calendar month, so consecutive months never share a sentence.
  const variant = new Date(summary.meta.asOf * 1000).getUTCMonth() % 2;
  const reading = { record, previousRecord, f, month: monthNames(summary.meta.asOf), choose: phrases => phrases[variant] };
  const section = {
    title: TITLE,
    body: joinParagraphs([
      joinSentences([describeBlocks(reading), describeSpace(reading)]),
      describePower(reading),
      joinSentences([describeRevenue(reading), describeSource(reading)])
    ]),
    metrics: networkMetrics(reading)
  };
  const unknown = verifyTokens(collectStrings(section), f.used);
  if (unknown.length) throw new Error(`Numeri on-chain non registrati (${id}): ${unknown.join(', ')}`);
  return section;
}

async function readRecord(siteDir, id) {
  try {
    return JSON.parse(await readFile(join(siteDir, 'content/onchain', `${id}.json`), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// null until sync-onchain.mjs has exported the month.
export async function loadOnchainSection(siteDir, id, summary) {
  const record = await readRecord(siteDir, id);
  if (!record) return null;
  const { tf, start } = parsePeriodId(id);
  const previousRecord = await readRecord(siteDir, periodId(tf, previousPeriodStart(tf, start)));
  return makeOnchainSection(summary, record, previousRecord, id);
}
