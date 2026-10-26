// Offline checks for the on-chain aggregates and section: node onlysats-analysis/onchain.test.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { makeOnchainSection } from './author.mjs';
import { aggregatePeriod, closedPeriodStarts, parsePeriodId, periodBounds, periodId, previousPeriodStart, subsidySats, supplySatsAfter } from './lib/onchain.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const at = iso => Date.parse(iso) / 1000;

// Protocol schedule: 19,6875 million BTC were issued before the fourth halving (block 840000).
assert.equal(supplySatsAfter(839999), 19687500e8);
assert.equal(subsidySats(840000), 3.125e8);
assert.equal(supplySatsAfter(0), 50e8);

// Periods: weeks start on Monday, months on the 1st; ids match the article ids.
assert.deepEqual(closedPeriodStarts('1w', at('2026-10-26T01:00:00Z'), 2), [at('2026-10-19T00:00:00Z'), at('2026-10-12T00:00:00Z')]);
assert.deepEqual(closedPeriodStarts('1w', at('2026-10-25T23:00:00Z'), 1), [at('2026-10-12T00:00:00Z')]);
assert.deepEqual(closedPeriodStarts('1mo', at('2026-03-01T00:00:00Z'), 2), [at('2026-02-01T00:00:00Z'), at('2026-01-01T00:00:00Z')]);
assert.equal(periodBounds('1mo', at('2026-02-01T00:00:00Z')).end, at('2026-03-01T00:00:00Z'));
assert.equal(previousPeriodStart('1mo', at('2026-01-01T00:00:00Z')), at('2025-12-01T00:00:00Z'));
assert.equal(periodId('1w', at('2026-10-19T00:00:00Z')), 'btc-1w-2026-10-19');
assert.deepEqual(parsePeriodId('btc-1mo-2026-08-01'), { tf: '1mo', start: at('2026-08-01T00:00:00Z') });
assert.equal(parsePeriodId('btc-weekly-2026-09-24'), null);

// Aggregation over synthetic blocks; a subsidy that breaks the schedule or a gap in heights is rejected.
const start = at('2026-09-14T00:00:00Z');
const row = (height, extra = {}) => ({ height, txs: 4000, totalfee: 2e6, subsidy: subsidySats(height), feerate_percentiles: [1, 1, 2, 4, 8], total_weight: 3.9e6, swtxs: 3600, utxo_increase_actual: -100, ...extra });
const stats = Array.from({ length: 1008 }, (_, index) => row(967000 + index));
const base = { tf: '1w', start, hashrate: 9.5e20, difficultyStart: 1.3e14, difficultyEnd: 1.36e14, lastHash: 'ab', node: '/Satoshi:31.1.0/', tipHeight: 970000, generatedAt: '2026-09-21T03:00:00Z' };
const record = aggregatePeriod({ ...base, stats });
assert.equal(record.id, 'btc-1w-2026-09-14');
assert.equal(record.blocks.count, 1008);
assert.equal(record.blocks.avgIntervalMin, 10);
assert.equal(record.mining.retargets, 1);
assert.equal(record.fees.medianFeerateSatVb, 2);
assert.equal(record.fees.totalBtc, 20.16);
assert.equal(record.activity.utxoNetChange, -100800);
assert.throws(() => aggregatePeriod({ ...base, stats: [row(967000), row(967002)] }), /non contigui/);
assert.throws(() => aggregatePeriod({ ...base, stats: [row(967000, { subsidy: 1 })] }), /Sovvenzione/);

// Section: every figure is registered, comparisons need the contiguous previous period, mismatches stop it.
const summary = JSON.parse(await readFile(join(dir, 'content/reports/btc-1w-2026-09-14/summary.json'), 'utf8'));
const previous = aggregatePeriod({ ...base, start: start - 7 * 86400, stats: stats.map(item => ({ ...item, height: item.height - 1008, subsidy: subsidySats(item.height - 1008) })), hashrate: 9e20 });
const section = makeOnchainSection(summary, record, previous, 'btc-1w-2026-09-14');
assert.match(section.section.body, /rispetto alla settimana precedente/);
assert.match(section.section.body, /set UTXO si è ridotto/);
assert.equal(section.metrics.length, 5);
assert.deepEqual(makeOnchainSection(summary, record, previous, 'btc-1w-2026-09-14'), section);
assert.doesNotMatch(makeOnchainSection(summary, record, null, 'btc-1w-2026-09-14').section.body, /rispetto/);
assert.throws(() => makeOnchainSection(summary, record, previous, 'btc-1w-2026-09-07'), /non relativi/);
assert.throws(() => makeOnchainSection(summary, record, record, 'btc-1w-2026-09-14'), /non contiguo/);

// The exported periods on disk produce a valid section for their article.
const exported = JSON.parse(await readFile(join(dir, 'content/onchain/btc-1w-2026-09-14.json'), 'utf8').catch(() => 'null'));
if (exported) makeOnchainSection(summary, exported, null, 'btc-1w-2026-09-14');
console.log('OK: aggregati e sezione on-chain');
