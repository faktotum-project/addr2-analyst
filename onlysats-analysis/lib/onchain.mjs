// On-chain aggregates for the period of a closed candle, computed from a Bitcoin Core node (see sync-onchain.mjs).
// A block belongs to the period when its median time past (BIP113) falls inside [start, end): unlike the block
// timestamp, the MTP never decreases with height, so the height range is unique and reproducible.
const HALVING_INTERVAL = 210000;
const INITIAL_SUBSIDY_SATS = 50e8;
const MAX_WEIGHT = 4e6;
const SATS = 1e8;

const round = (value, digits = 2) => value == null || !Number.isFinite(value) ? null : +value.toFixed(digits);

export function periodBounds(tf, startSec) {
  const start = new Date(startSec * 1000);
  const end = tf === '1mo'
    ? Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1) / 1000
    : startSec + 7 * 86400;
  return { start: startSec, end };
}

export function previousPeriodStart(tf, startSec) {
  if (tf !== '1mo') return startSec - 7 * 86400;
  const start = new Date(startSec * 1000);
  return Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1) / 1000;
}

// Starts of the `count` most recent periods that ended before `nowSec`, newest first.
export function closedPeriodStarts(tf, nowSec, count) {
  const now = new Date(nowSec * 1000);
  let start = tf === '1mo'
    ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000
    : Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (now.getUTCDay() + 6) % 7) / 1000;
  const starts = [];
  while (starts.length < count) {
    start = previousPeriodStart(tf, start);
    starts.push(start);
  }
  return starts;
}

export const periodId = (tf, startSec) => `btc-${tf}-${new Date(startSec * 1000).toISOString().slice(0, 10)}`;

export function parsePeriodId(id) {
  const match = /^btc-(1w|1mo)-(\d{4}-\d{2}-\d{2})$/.exec(id);
  return match ? { tf: match[1], start: Date.parse(`${match[2]}T00:00:00Z`) / 1000 } : null;
}

export const subsidySats = height => Math.floor(INITIAL_SUBSIDY_SATS / 2 ** Math.floor(height / HALVING_INTERVAL));

// Coins issued by the subsidies of blocks 0..height (genesis included, as in the usual supply figures).
export function supplySatsAfter(height) {
  let total = 0;
  for (let era = 0, from = 0; from <= height; era++, from += HALVING_INTERVAL) {
    const blocks = Math.min(height, from + HALVING_INTERVAL - 1) - from + 1;
    total += blocks * Math.floor(INITIAL_SUBSIDY_SATS / 2 ** era);
  }
  return total;
}

const median = values => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

// stats: getblockstats rows for every block of the period, in height order.
export function aggregatePeriod({ tf, start, stats, hashrate, difficultyStart, difficultyEnd, lastHash, node, tipHeight, generatedAt }) {
  const { end } = periodBounds(tf, start);
  if (!stats.length) throw new Error(`Nessun blocco nel periodo ${periodId(tf, start)}`);
  stats.forEach((row, index) => {
    if (index && row.height !== stats[index - 1].height + 1) throw new Error(`Blocchi non contigui all'altezza ${row.height}`);
  });
  const first = stats[0].height;
  const last = stats.at(-1).height;
  const sum = key => stats.reduce((total, row) => total + row[key], 0);
  const txs = sum('txs');
  const feeSats = sum('totalfee');
  const subsidy = sum('subsidy');
  const expectedSubsidy = stats.reduce((total, row) => total + subsidySats(row.height), 0);
  if (subsidy !== expectedSubsidy) throw new Error(`Sovvenzione dei blocchi diversa da quella del protocollo (${subsidy} contro ${expectedSubsidy} sats)`);
  const periodSec = end - start;
  const supply = supplySatsAfter(last);
  return {
    v: 1,
    id: periodId(tf, start),
    timeframe: tf,
    period: { start: new Date(start * 1000).toISOString(), end: new Date(end * 1000).toISOString(), rule: 'median time past' },
    blocks: {
      first, last, count: stats.length, lastHash,
      expected: Math.round(periodSec / 600),
      avgIntervalMin: round(periodSec / stats.length / 60, 2)
    },
    mining: {
      hashrateEhs: round(hashrate / 1e18, 1),
      difficultyStart: Math.round(difficultyStart),
      difficultyEnd: Math.round(difficultyEnd),
      difficultyChangePct: round((difficultyEnd / difficultyStart - 1) * 100, 2),
      retargets: stats.filter(row => row.height % 2016 === 0).length
    },
    activity: {
      txs,
      txsPerBlock: Math.round(txs / stats.length),
      segwitTxPct: round(sum('swtxs') / txs * 100, 1),
      avgBlockWeightPct: round(sum('total_weight') / stats.length / MAX_WEIGHT * 100, 1),
      utxoNetChange: sum('utxo_increase_actual')
    },
    fees: {
      totalBtc: round(feeSats / SATS, 4),
      perBlockBtc: round(feeSats / stats.length / SATS, 5),
      medianFeerateSatVb: round(median(stats.map(row => row.feerate_percentiles?.[2])), 1),
      p90FeerateSatVb: round(median(stats.map(row => row.feerate_percentiles?.[4])), 1),
      shareOfRevenuePct: round(feeSats / (feeSats + subsidy) * 100, 2)
    },
    issuance: {
      subsidyBtc: round(subsidy / SATS, 4),
      minerRevenueBtc: round((subsidy + feeSats) / SATS, 4),
      supplyEndBtc: round(supply / SATS, 2),
      maxSupplyPct: round(supply / (21e6 * SATS) * 100, 2),
      annualizedInflationPct: round(subsidy / (supply - subsidy) * (365.25 * 86400 / periodSec) * 100, 2)
    },
    source: { name: 'Nodo Bitcoin Core di OnlySats', node, tipHeight, generatedAt }
  };
}
