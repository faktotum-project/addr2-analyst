#!/usr/bin/env node
// Runs on the machine that hosts the Bitcoin node: writes content/onchain/<id>.json with the aggregates of
// each closed 1w/1mo period (see lib/onchain.mjs). The GitHub workflow then adds the on-chain section to the
// Pro reading of the matching article. A period is exported only once it is final: some block after it has
// a median time past past the period end, and its last block has at least `--confirmations` confirmations.
//   node onlysats-analysis/sync-onchain.mjs [--tf 1w,1mo] [--count 3] [--confirmations 6] [--push] [--dry-run]
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify, parseArgs } from 'node:util';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nodeRpc } from './lib/node-rpc.mjs';
import { aggregatePeriod, closedPeriodStarts, parsePeriodId, periodBounds, periodId, previousPeriodStart } from './lib/onchain.mjs';

const exec = promisify(execFile);
const siteDir = dirname(fileURLToPath(import.meta.url));
const onchainDir = join(siteDir, 'content/onchain');
const { values: args } = parseArgs({ options: {
  tf: { type: 'string', default: '1mo' },
  count: { type: 'string', default: '3' },
  confirmations: { type: 'string', default: '6' },
  push: { type: 'boolean', default: false },
  'dry-run': { type: 'boolean', default: false }
} });
const STATS_FIELDS = ['height', 'txs', 'totalfee', 'subsidy', 'feerate_percentiles', 'total_weight', 'swtxs', 'utxo_increase_actual'];
const BATCH = 250;

const rpc = nodeRpc();
const info = await rpc.call('getblockchaininfo');
if (info.chain !== 'main') throw new Error(`Il nodo è sulla rete ${info.chain}, serve mainnet.`);
if (info.initialblockdownload || info.headers > info.blocks) throw new Error('Il nodo non è sincronizzato.');
const tip = info.blocks;
const { subversion } = await rpc.call('getnetworkinfo');

const headers = new Map();
async function header(height) {
  if (!headers.has(height)) headers.set(height, await rpc.call('getblockheader', [await rpc.call('getblockhash', [height])]));
  return headers.get(height);
}
// Lowest height whose median time past is >= seconds (tip + 1 when none is).
async function firstAtOrAfter(seconds) {
  let low = 0, high = tip + 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((await header(middle)).mediantime >= seconds) high = middle;
    else low = middle + 1;
  }
  return low;
}

async function computePeriod(tf, start) {
  const { end } = periodBounds(tf, start);
  const first = await firstAtOrAfter(start);
  const next = await firstAtOrAfter(end);
  if (next > tip) return { pending: 'nessun blocco successivo alla fine del periodo' };
  const last = next - 1;
  if (tip - last + 1 < Number(args.confirmations)) return { pending: `ultimo blocco con meno di ${args.confirmations} conferme` };
  const heights = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  const stats = [];
  for (let index = 0; index < heights.length; index += BATCH) {
    stats.push(...await rpc.batch(heights.slice(index, index + BATCH).map(height => ['getblockstats', [height, STATS_FIELDS]])));
  }
  const hashrate = await rpc.call('getnetworkhashps', [heights.length, last]);
  const firstHeader = await header(first);
  const lastHeader = await header(last);
  return {
    record: aggregatePeriod({
      tf, start, stats, hashrate,
      difficultyStart: firstHeader.difficulty,
      difficultyEnd: lastHeader.difficulty,
      lastHash: lastHeader.hash,
      node: subversion,
      tipHeight: tip,
      generatedAt: new Date().toISOString()
    })
  };
}

// Recent closed periods, the periods of the published articles, and the period before each (for comparisons).
const articles = JSON.parse(await readFile(join(siteDir, 'content/articles.json'), 'utf8'));
const targets = new Map();
const add = (tf, start) => targets.set(periodId(tf, start), { tf, start });
for (const tf of args.tf.split(',').map(value => value.trim()).filter(Boolean)) {
  if (tf !== '1mo') throw new Error(`Timeframe non supportato: ${tf} (solo 1mo mensile)`);
  for (const start of closedPeriodStarts(tf, Date.now() / 1000, Number(args.count))) add(tf, start);
}
for (const entry of articles) {
  const period = parsePeriodId(entry.id);
  if (period) add(period.tf, period.start);
}
for (const { tf, start } of [...targets.values()]) add(tf, previousPeriodStart(tf, start));

const exists = file => access(file).then(() => true, () => false);
const written = [];
for (const [id, { tf, start }] of [...targets].sort(([a], [b]) => a.localeCompare(b))) {
  const file = join(onchainDir, `${id}.json`);
  if (await exists(file)) continue;
  const result = await computePeriod(tf, start);
  if (result.pending) { console.log(`${id}: non ancora definitivo (${result.pending}).`); continue; }
  written.push(basename(file));
  const { blocks, mining, fees } = result.record;
  console.log(`${id}: blocchi ${blocks.first}-${blocks.last} (${blocks.count}), hashrate ${mining.hashrateEhs} EH/s, fee ${fees.totalBtc} BTC`);
  if (!args['dry-run']) {
    await mkdir(onchainDir, { recursive: true });
    await writeFile(file, JSON.stringify(result.record, null, 2) + '\n');
  }
}
console.log(written.length ? `Dati on-chain esportati: ${written.join(', ')}` : 'Nessun periodo nuovo da esportare.');

if (args.push && written.length && !args['dry-run']) {
  const repo = join(siteDir, '..');
  const git = (...cmd) => exec('git', cmd, { cwd: repo });
  const branch = (await git('rev-parse', '--abbrev-ref', 'HEAD')).stdout.trim();
  if (branch !== 'main') throw new Error(`--push pubblica su main: il repository è sul branch ${branch}. File scritti ma non pubblicati.`);
  await git('add', 'onlysats-analysis/content/onchain');
  await git('commit', '-m', `OnlySats: dati on-chain (${written.length})`, '--', 'onlysats-analysis/content/onchain');
  await git('pull', '--rebase', '--autostash', 'origin', 'main');
  await git('push', 'origin', 'HEAD:main');
  console.log('Dati on-chain pubblicati nel repository.');
}
