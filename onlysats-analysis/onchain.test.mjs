// Offline checks for the on-chain aggregates and the network section: node onlysats-analysis/onchain.test.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { aggregatePeriod, closedPeriodStarts, parsePeriodId, periodBounds, periodId, previousPeriodStart, subsidySats, supplySatsAfter } from './lib/onchain.mjs';
import { loadOnchainSection, makeOnchainSection } from './lib/onchain-section.mjs';
import { networkReadabilityProblems } from './lib/readability.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const at = iso => Date.parse(iso) / 1000;

// Protocol schedule: 19,6875 million BTC were issued before the fourth halving (block 840000).
assert.equal(supplySatsAfter(839999), 19687500e8);
assert.equal(subsidySats(840000), 3.125e8);
assert.equal(supplySatsAfter(0), 50e8);

// Monthly periods start on the 1st; ids match the article ids.
assert.deepEqual(closedPeriodStarts('1mo', at('2026-03-01T00:00:00Z'), 2), [at('2026-02-01T00:00:00Z'), at('2026-01-01T00:00:00Z')]);
assert.equal(periodBounds('1mo', at('2026-02-01T00:00:00Z')).end, at('2026-03-01T00:00:00Z'));
assert.equal(previousPeriodStart('1mo', at('2026-01-01T00:00:00Z')), at('2025-12-01T00:00:00Z'));
assert.equal(periodId('1mo', at('2026-10-01T00:00:00Z')), 'btc-1mo-2026-10-01');
assert.deepEqual(parsePeriodId('btc-1mo-2026-08-01'), { tf: '1mo', start: at('2026-08-01T00:00:00Z') });
assert.equal(parsePeriodId('btc-weekly-2026-09-24'), null);

// Aggregation over synthetic monthly blocks; a subsidy that breaks the schedule or a gap in heights is rejected.
const start = at('2026-08-01T00:00:00Z');
const prevStart = at('2026-07-01T00:00:00Z');
const row = (height, extra = {}) => ({ height, txs: 4000, totalfee: 2e6, subsidy: subsidySats(height), feerate_percentiles: [1, 1, 2, 4, 8], total_weight: 3.9e6, swtxs: 3600, utxo_increase_actual: -100, ...extra });
const stats = Array.from({ length: 4464 }, (_, index) => row(960000 + index));
const base = { tf: '1mo', start, hashrate: 9.5e20, difficultyStart: 1.3e14, difficultyEnd: 1.36e14, lastHash: 'ab', node: '/Satoshi:31.1.0/', tipHeight: 970000, generatedAt: '2026-09-01T03:00:00Z' };
const record = aggregatePeriod({ ...base, stats });
assert.equal(record.id, 'btc-1mo-2026-08-01');
assert.equal(record.blocks.count, 4464);
assert.equal(record.blocks.avgIntervalMin, 10);
assert.equal(record.fees.medianFeerateSatVb, 2);
assert.equal(record.activity.utxoNetChange, -446400);
assert.throws(() => aggregatePeriod({ ...base, stats: [row(960000), row(960002)] }), /non contigui/);
assert.throws(() => aggregatePeriod({ ...base, stats: [row(960000, { subsidy: 1 })] }), /Sovvenzione/);

// Section: every figure is registered, comparisons need the contiguous previous month, mismatches stop it.
const summary = JSON.parse(await readFile(join(dir, 'content/reports/btc-1mo-2026-08-01/summary.json'), 'utf8'));
const previous = aggregatePeriod({ ...base, start: prevStart, stats: stats.map(item => ({ ...item, height: item.height - 4464, subsidy: subsidySats(item.height - 4464) })), hashrate: 9e20 });
const id = 'btc-1mo-2026-08-01';
const section = makeOnchainSection(summary, record, previous, id);
assert.deepEqual(Object.keys(section), ['title', 'body', 'metrics']);
assert.equal(section.title, 'Cosa è successo nella rete');
assert.deepEqual(networkReadabilityProblems(section), []);
assert.match(section.body, /salita del 6% circa/);
assert.ok(section.metrics.some(([label, value]) => label === 'Potenza di calcolo rispetto a luglio' && value === '+5,6%'));
assert.deepEqual(makeOnchainSection(summary, record, previous, id), section);
const alone = makeOnchainSection(summary, record, null, id);
assert.doesNotMatch(JSON.stringify(alone), /luglio/);
assert.throws(() => makeOnchainSection(summary, record, previous, 'btc-1mo-2026-07-01'), /non relativi/);
assert.throws(() => makeOnchainSection(summary, record, record, id), /non contiguo/);

// Every wording branch, in both phrasings, stays readable and free of causes, price forecasts and verdicts on miners.
const sentencesOf = ({ body }) => body.split(/\n{2,}|(?<=[.!?])\s+/);
for (const count of [3900, 4300, 4464, 4600, 4900]) {
  for (const [share, weight, hashrate] of [[0.7, 98.2, 908], [12, 85, 800], [40, 60, 1000], [70, 81, 990]]) {
    const texts = ['2026-08', '2026-09'].map((month, index) => {
      const monthStart = at(`${month}-01T00:00:00Z`);
      const change = {
        id: `btc-1mo-${month}-01`,
        period: { start: new Date(monthStart * 1000).toISOString(), end: new Date(periodBounds('1mo', monthStart).end * 1000).toISOString() },
        blocks: { ...record.blocks, count },
        mining: { ...record.mining, hashrateEhs: index ? hashrate * 1.11 : hashrate },
        activity: { ...record.activity, avgBlockWeightPct: weight },
        fees: { ...record.fees, shareOfRevenuePct: share }
      };
      return { ...record, ...change };
    });
    const sections = texts.map((item, index) => makeOnchainSection({ meta: { timeframe: '1mo', asOf: Date.parse(item.period.start) / 1000 } }, item, index ? texts[0] : previous, item.id));
    for (const item of sections) {
      assert.deepEqual(networkReadabilityProblems(item), [], item.body);
      assert.doesNotMatch(item.body, /undefined|NaN|null|\ba a(?:prile|gosto)|\bdel (?:0,|1,|1%|8|11[,%])|margini|redditività|sentiment/);
    }
    const seen = new Set(sentencesOf(sections[0]));
    assert.deepEqual(sentencesOf(sections[1]).filter(sentence => seen.has(sentence)), []);
  }
}

// The exported months on disk produce a readable section; a month without data has none.
for (const month of ['08', '09']) {
  const report = JSON.parse(await readFile(join(dir, `content/reports/btc-1mo-2026-${month}-01/summary.json`), 'utf8'));
  const published = await loadOnchainSection(dir, `btc-1mo-2026-${month}-01`, report);
  assert.deepEqual(networkReadabilityProblems(published), []);
}
assert.equal(await loadOnchainSection(dir, 'btc-1mo-2020-01-01', summary), null);
console.log('OK: aggregati e sezione rete mensili');
