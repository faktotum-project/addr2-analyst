// Offline contract checks for supportResistance (see BUILD_PHASES_LEVELS.md): node btc-ta/scripts/levels.test.mjs
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { computeAll } from './lib/indicators.mjs';
import { pivots, supportResistance } from './lib/structure.mjs';

const reportsDir = join(dirname(fileURLToPath(import.meta.url)), '../../onlysats-analysis/content/reports');

// Same values as analyze.mjs, which runs on import and cannot export them.
const PIVOT_K = { '15m': 4, '1h': 4, '4h': 5, '1d': 5, '1w': 3, '1mo': 2 };
const TOL_ATR = 0.6;
const DEFAULT_MAX = 4;
const RECENT_SHARE = 0.25;
const LEVEL_FIELDS = ['price', 'touches', 'strength', 'lastTouchTime', 'barsSinceTouch', 'low', 'high', 'highs', 'lows'];

const failures = [];
let checks = 0;
function check(name, run) {
  checks++;
  try { run(); } catch (err) { failures.push({ name, message: err.message }); }
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---- oracle derived from the contract, not from an implementation ----

const isRecent = (barsSinceTouch, barCount) => barsSinceTouch < barCount * RECENT_SHARE;
const allPivots = piv => [...piv.highs, ...piv.lows].sort((a, b) => a.price - b.price);
const describe = level => level ? `${level.price.toFixed(2)} [${level.low}, ${level.high}] x${level.touches}` : 'nessuno';

// Pivots isolated by gaps wider than tol must form one zone when they fit the width limit, which is tol from the
// close upwards and shrinks proportionally below it. Kept in its own check, 'gruppi compatti'.
function unambiguousGroups(piv, tol, close) {
  const groups = [];
  for (const p of allPivots(piv)) {
    const last = groups.at(-1);
    if (last && p.price - last.at(-1).price <= tol) last.push(p);
    else groups.push([p]);
  }
  return groups.filter(g => g.at(-1).price - g[0].price <= tol * Math.min(1, g[0].price / close));
}

function assertLevelShape(level, c, piv) {
  for (const field of LEVEL_FIELDS) assert.ok(Number.isFinite(level[field]), `campo ${field} mancante o non numerico: ${level[field]}`);
  const rounding = Math.abs(level.price) * 1e-12;
  assert.ok(level.low <= level.price + rounding && level.price <= level.high + rounding, `prezzo fuori dalla zona: ${describe(level)}`);
  assert.equal(level.touches, level.highs + level.lows, 'touches = highs + lows');

  const inside = pts => pts.filter(p => p.price >= level.low && p.price <= level.high);
  const members = inside([...piv.highs, ...piv.lows]);
  assert.ok(members.some(p => p.price === level.low) && members.some(p => p.price === level.high), 'gli estremi sono prezzi di pivot');
  assert.ok(level.highs <= inside(piv.highs).length && level.lows <= inside(piv.lows).length, 'conteggi oltre i pivot nella zona');
  assert.ok(members.some(p => c.length - 1 - p.i === level.barsSinceTouch), 'barsSinceTouch di un pivot della zona');
  assert.equal(level.lastTouchTime, c[c.length - 1 - level.barsSinceTouch].time, 'lastTouchTime coerente');
  assert.ok(level.touches >= 2 || isRecent(level.barsSinceTouch, c.length), `livello non valido: ${describe(level)}`);
}

function assertNearestPresent({ supports, resistances }, c, piv, tol) {
  const close = c.at(-1).close;
  // A zone holding a recent pivot is valid. Beyond tol from the close that zone cannot contain the close either.
  const recent = allPivots(piv).filter(p => isRecent(c.length - 1 - p.i, c.length));
  const below = recent.filter(p => p.price < close - tol).at(-1);
  const above = recent.find(p => p.price > close + tol);
  if (below) assert.ok(supports[0]?.price >= below.price - tol, `supporto vicino a ${below.price} assente, primo: ${describe(supports[0])}, chiusura ${close}`);
  if (above) assert.ok(resistances[0]?.price <= above.price + tol, `resistenza vicina a ${above.price} assente, prima: ${describe(resistances[0])}, chiusura ${close}`);
}

function assertCompactGroupsKept({ supports, resistances }, c, piv, tol) {
  const close = c.at(-1).close;
  for (const group of unambiguousGroups(piv, tol, c.at(-1).close)) {
    const low = group[0].price, high = group.at(-1).price;
    const lastTouch = Math.max(...group.map(p => p.i));
    if (group.length < 2 && !isRecent(c.length - 1 - lastTouch, c.length)) continue;
    if (high < close) assert.ok(supports[0]?.price >= low, `supporto [${low}, ${high}] scartato, primo: ${describe(supports[0])}, chiusura ${close}`);
    else if (low > close) assert.ok(resistances[0]?.price <= high, `resistenza [${low}, ${high}] scartata, prima: ${describe(resistances[0])}, chiusura ${close}`);
    else assert.ok([supports[0], resistances[0]].some(l => l?.low === low && l?.high === high), `zona [${low}, ${high}] con la chiusura ${close} dentro assente dai primi livelli`);
  }
}

function assertSidesAndOrder({ supports, resistances }, close, max) {
  assert.ok(supports.length <= max && resistances.length <= max, `oltre max=${max}: ${supports.length} e ${resistances.length}`);
  assert.ok(supports.every(l => l.price < close), 'supporti sotto la chiusura');
  assert.ok(resistances.every(l => l.price >= close), 'resistenze dalla chiusura in su');
  for (let i = 1; i < supports.length; i++) assert.ok(supports[i - 1].price > supports[i].price, 'supporti dal più vicino');
  for (let i = 1; i < resistances.length; i++) assert.ok(resistances[i - 1].price < resistances[i].price, 'resistenze dalla più vicina');
}

// One check per criterion, so a failure on one does not hide the others.
function checkContract(name, c, piv, tol, { max, random = seededRandom(1) } = {}) {
  const run = input => max === undefined ? supportResistance(c, input, tol) : supportResistance(c, input, tol, max);
  const result = run(structuredClone(piv));
  const levels = [...result.supports, ...result.resistances];
  check(`${name}: campi`, () => levels.forEach(l => assertLevelShape(l, c, piv)));
  check(`${name}: larghezza`, () => levels.forEach(l => assert.ok(l.high - l.low <= tol * Math.min(1, l.low / c.at(-1).close), `zona larga ${l.high - l.low}, tol ${tol}, minimo ${l.low}`)));
  check(`${name}: lato, ordine, limite`, () => assertSidesAndOrder(result, c.at(-1).close, max ?? DEFAULT_MAX));
  check(`${name}: livello più vicino`, () => assertNearestPresent(result, c, piv, tol));
  check(`${name}: gruppi compatti`, () => assertCompactGroupsKept(result, c, piv, tol));
  check(`${name}: indipendenza dall'ordine`, () => {
    const input = { highs: shuffled(piv.highs, random), lows: shuffled(piv.lows, random) };
    const before = structuredClone(input);
    assert.deepEqual(run(input), result);
    assert.deepEqual(input, before, 'i pivot in ingresso non vanno modificati');
  });
  return result;
}

function analyzeInputs(c, tf) {
  const tol = computeAll(c).atr.at(-1) * TOL_ATR;
  assert.ok(tol > 0, 'ATR disponibile');
  return { piv: pivots(c, PIVOT_K[tf]), tol };
}

// ---- synthetic pivots around a chosen close ----

const DAY = 86400;
// Each touch is [price, bar, 'H' | 'L']; candles contain their own touches.
function scenario(close, touches, bars = 100) {
  const c = Array.from({ length: bars }, (_, i) => {
    const prices = [close, ...touches.filter(t => t[1] === i).map(t => t[0])];
    return { time: 1600000000 + i * DAY, open: close, high: Math.max(...prices), low: Math.min(...prices), close, volume: 1 };
  });
  const ofKind = kind => touches.filter(t => t[2] === kind).map(([price, i]) => ({ i, price }));
  return { c, piv: { highs: ofKind('H'), lows: ofKind('L') } };
}
const kindOf = i => i % 2 ? 'H' : 'L';

{
  // 21 points, 0.9 apart with tol 1, from 91 to 109: single linkage merges all of them.
  const { c, piv } = scenario(100.3, Array.from({ length: 21 }, (_, i) => [91 + i * 0.9, 76 + i, kindOf(i)]));
  const { supports, resistances } = checkContract('catena', c, piv, 1);
  check('catena: livelli su entrambi i lati', () => assert.ok(supports.length && resistances.length, `${supports.length} supporti, ${resistances.length} resistenze`));
}

{
  const { c, piv } = scenario(100, [[89.75, 60, 'L'], [90, 70, 'L'], [90.25, 80, 'H'], [110, 65, 'H']]);
  const { supports, resistances } = checkContract('conteggi', c, piv, 1);
  check('conteggi: massimi, minimi ed estremi', () => {
    assert.equal(supports.length, 1);
    const { low, high, highs, lows, touches, barsSinceTouch } = supports[0];
    assert.deepEqual({ low, high, highs, lows, touches, barsSinceTouch }, { low: 89.75, high: 90.25, highs: 1, lows: 2, touches: 3, barsSinceTouch: 19 });
  });
  check('conteggi: tocco singolo e vecchio escluso', () => assert.deepEqual(resistances, []));
}

{
  const { c, piv } = scenario(100, [[89.5, 80, 'L'], [90, 85, 'L'], [90.5, 90, 'H']]);
  checkContract('zona larga esattamente tol', c, piv, 1);
}

for (const [side, sign] of [['supports', -1], ['resistances', 1]]) {
  // Six strong zones far away and one weak recent touch next to the close.
  const strong = Array.from({ length: 6 }, (_, z) => Array.from({ length: 5 }, (_, k) => [100 + sign * (20 + z * 10 + k * 0.02), 50 + z * 6 + k, kindOf(k)])).flat();
  const { c, piv } = scenario(100, [...strong, [100 + sign * 5, 80, sign < 0 ? 'L' : 'H']]);
  for (const max of [undefined, 1, 2, 10]) {
    const name = `debole ma vicino, ${side}, max ${max ?? 'predefinito'}`;
    const result = checkContract(name, c, piv, 1, { max });
    check(`${name}: in prima posizione`, () => {
      assert.equal(result[side][0].price, 100 + sign * 5);
      assert.equal(result[side].length, Math.min(max ?? DEFAULT_MAX, 7));
    });
  }
}

// Rule kept from the original code: the level price decides, below the close is support, otherwise resistance.
for (const [name, prices, side, other] of [
  ['sotto', [99, 99.2, 100.8], 'supports', 'resistances'],
  ['sopra', [99.2, 100.8, 101], 'resistances', 'supports'],
  ['uguale', [99.5, 100, 100.5], 'resistances', 'supports'],
]) {
  const { c, piv } = scenario(100, prices.map((p, i) => [p, 80 + i, kindOf(i)]));
  const result = checkContract(`chiusura nella zona, livello ${name}`, c, piv, 2);
  check(`chiusura nella zona, livello ${name}: un solo lato`, () => {
    assert.equal(result[side].length, 1);
    assert.deepEqual(result[other], []);
    assert.deepEqual([result[side][0].low, result[side][0].high], [prices[0], prices.at(-1)]);
  });
}

{
  const touches = [[90, 80, 'L'], [95, 85, 'H'], [105, 88, 'L'], [110, 92, 'H']];
  const atHigh = scenario(120, touches), atLow = scenario(80, touches);
  const top = checkContract('massimo storico', atHigh.c, atHigh.piv, 1);
  check('massimo storico: nessuna resistenza', () => assert.deepEqual([top.resistances.length, top.supports.length], [0, 4]));
  const bottom = checkContract('minimo storico', atLow.c, atLow.piv, 1);
  check('minimo storico: nessun supporto', () => assert.deepEqual([bottom.supports.length, bottom.resistances.length], [0, 4]));
  const empty = scenario(100, []);
  check('nessun pivot: liste vuote', () => assert.deepEqual(supportResistance(empty.c, empty.piv, 1), { supports: [], resistances: [] }));
}

// ---- published monthly reports ----

const months = (await readdir(reportsDir)).filter(name => name.startsWith('btc-1mo-')).sort();
check('report pubblicati presenti', () => {
  for (const month of ['2026-08', '2026-09', '2026-10', '2026-11']) assert.ok(months.includes(`btc-1mo-${month}-01`), month);
});
for (const month of months) {
  const c = JSON.parse(await readFile(join(reportsDir, month, 'candles.json'), 'utf8'));
  const { piv, tol } = analyzeInputs(c, '1mo');
  const { supports, resistances } = checkContract(month, c, piv, tol);
  if (month === 'btc-1mo-2026-11-01') check(`${month}: primo supporto tra 49.000 e 59.613`, () => {
    assert.ok(supports[0]?.price >= 49000 && supports[0].price <= 59613, describe(supports[0]));
  });
  if (month === 'btc-1mo-2026-10-01') check(`${month}: prima resistenza sotto 88.000`, () => {
    assert.ok(resistances[0]?.price < 88000, describe(resistances[0]));
  });
}

// ---- generated candles ----

const BAR_SECONDS = { '15m': 900, '1h': 3600, '4h': 14400, '1d': DAY, '1w': 7 * DAY, '1mo': 30 * DAY };
const BAR_VOLATILITY = { '15m': 0.003, '1h': 0.006, '4h': 0.012, '1d': 0.028, '1w': 0.08, '1mo': 0.18 };

// Random walk whose drift changes every 10 to 50 bars: trends, ranges and reversals.
function randomCandles(random, tf, bars) {
  const volatility = BAR_VOLATILITY[tf];
  let close = 1000 + random() * 90000, drift = 0, regimeEnd = 0;
  return Array.from({ length: bars }, (_, i) => {
    if (i === regimeEnd) { drift = (random() - 0.5) * volatility * 0.6; regimeEnd += 10 + Math.floor(random() * 41); }
    const open = close;
    close = open * Math.exp(drift + (random() + random() - 1) * volatility);
    const high = Math.max(open, close) * (1 + random() * volatility * 0.5);
    const low = Math.min(open, close) * (1 - random() * volatility * 0.5);
    const cents = v => +v.toFixed(2);
    return { time: 1500000000 + i * BAR_SECONDS[tf], open: cents(open), high: cents(high), low: cents(low), close: cents(close), volume: 1 + random() };
  });
}

const timeframes = Object.keys(PIVOT_K);
timeframes.forEach((tf, index) => {
  const random = seededRandom(2026 + index);
  const c = randomCandles(random, tf, 500);
  const { piv, tol } = analyzeInputs(c, tf);
  checkContract(`generato ${tf}`, c, piv, tol, { random });
});

for (let seed = 1; seed <= 500; seed++) {
  const random = seededRandom(seed);
  const tf = timeframes[seed % timeframes.length];
  const c = randomCandles(random, tf, 60 + Math.floor(random() * 441));
  const { piv, tol } = analyzeInputs(c, tf);
  checkContract(`casuale seme ${seed} (${tf})`, c, piv, tol, { max: 1 + Math.floor(random() * 6), random });
}

if (failures.length) {
  const isRandom = f => f.name.startsWith('casuale');
  const shown = [...failures.filter(f => !isRandom(f)), ...failures.filter(isRandom).slice(0, 10)];
  for (const { name, message } of shown) console.error(`FALLITO ${name}\n  ${message.split('\n')[0]}`);
  const perCriterion = Object.entries(Object.groupBy(failures, f => f.name.split(': ').at(-1))).map(([criterion, list]) => `${criterion} ${list.length}`);
  console.error(`per criterio: ${perCriterion.join('; ')}`);
  console.error(`levels: ${failures.length} controlli falliti su ${checks}, mostrati ${shown.length}`);
  process.exit(1);
}
console.log(`levels OK (${checks} controlli)`);
