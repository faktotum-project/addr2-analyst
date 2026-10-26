// Nodo Bitcoin locale: metriche on-chain verificabili (Bitcoin Core RPC + API mempool) e audit delle candele.
// Si attiva solo con --onchain node oppure BTC_TA_ONCHAIN=node: importare questo modulo non legge file
// e non apre connessioni. Configurazione:
//   BTC_NODE_DATADIR   cartella dati del nodo, contiene .cookie (per esempio /percorso/datadir)
//   BTC_NODE_COOKIE    percorso alternativo del file .cookie
//   BTC_NODE_RPC       endpoint RPC (predefinito http://127.0.0.1:8332)
//   BTC_MEMPOOL_API    base dell'API mempool locale (predefinita http://127.0.0.1:8999/api/v1)
// Il contenuto del .cookie non viene mai scritto nei log, nei warning, negli errori o nei summary.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getJSON } from '../http.mjs';

const ATTRIBUTION = 'Bitcoin Core locale (dati verificati in locale)';
// Passo atteso della griglia temporale. Duplicato rispetto a data.mjs di proposito: evita un ciclo ESM
// fra provider e livello dati, e qui serve anche per l'allineamento dei timestamp.
const TF_STEP = { '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800, '1mo': null };
const MONDAY_OFFSET = 4 * 86400; // 1970-01-01 era un giovedì

const r = (v, d = 2) => v == null || !Number.isFinite(+v) ? null : +(+v).toFixed(d);

function config() {
  const datadir = process.env.BTC_NODE_DATADIR;
  const cookiePath = process.env.BTC_NODE_COOKIE || (datadir ? join(datadir, '.cookie') : null);
  if (!cookiePath) throw new Error('nodo Bitcoin non configurato: imposta BTC_NODE_DATADIR (cartella del nodo, con .cookie) oppure BTC_NODE_COOKIE');
  return {
    cookiePath,
    rpcUrl: process.env.BTC_NODE_RPC || 'http://127.0.0.1:8332',
    apiBase: (process.env.BTC_MEMPOOL_API || 'http://127.0.0.1:8999/api/v1').replace(/\/$/, ''),
  };
}

async function rpc(cfg, method, params = []) {
  const auth = (await readFile(cfg.cookiePath, 'utf8')).trim();
  const res = await fetch(cfg.rpcUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(auth).toString('base64')}` },
    body: JSON.stringify({ jsonrpc: '1.0', id: 'btc-ta', method, params }),
  });
  if (!res.ok) throw new Error(`RPC ${method}: HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`RPC ${method}: ${json.error.message}`);
  return json.result;
}

// Le fonti opzionali non devono mai interrompere il caricamento: un guasto diventa null.
const settle = promise => promise.then(v => v, () => null);

// Somma i satoshi dei blocchi pubblicati dall'API mempool. avgRewards include gia' le fee:
// la sovvenzione e' quindi ricavo totale meno commissioni.
export function aggregateMinerRevenue(rewardRows, feeRows) {
  const rows = Array.isArray(rewardRows) ? rewardRows.filter(x => x && Number.isFinite(+x.avgRewards)) : [];
  if (!rows.length) return null;
  const totalSats = rows.reduce((a, x) => a + (+x.avgRewards), 0);
  const feeSats = (Array.isArray(feeRows) ? feeRows : []).reduce((a, x) => a + (Number(x?.avgFees) || 0), 0);
  const ts = rows.map(x => Number(x.timestamp)).filter(Number.isFinite).sort((a, b) => a - b);
  return {
    blocks: rows.length,
    subsidyBtc: r((totalSats - feeSats) / 1e8, 8),
    feesBtc: r(feeSats / 1e8, 8),
    totalBtc: r(totalSats / 1e8, 8),
    avgBlockIntervalSec: ts.length > 1 ? Math.round((ts[ts.length - 1] - ts[0]) / (ts.length - 1)) : null,
  };
}

export const onchain = {
  id: 'node',
  name: 'Nodo Bitcoin Core locale',
  attribution: ATTRIBUTION,
  terms: null,
  async fetchOnchain() {
    const cfg = config();
    const info = await rpc(cfg, 'getblockchaininfo'); // obbligatorio: senza nodo il ruolo si disattiva
    const [mempool, network, feeEstimate] = await Promise.all([
      settle(rpc(cfg, 'getmempoolinfo')), settle(rpc(cfg, 'getnetworkinfo')),
      settle(rpc(cfg, 'estimatesmartfee', [6])),
    ]);
    const [apiFees, hashrate, difficulty, rewards, blockFees, priceDoc] = await Promise.all([
      settle(getJSON(`${cfg.apiBase}/fees/recommended`, { retries: 0 })),
      settle(getJSON(`${cfg.apiBase}/mining/hashrate/1m`, { retries: 0 })),
      settle(getJSON(`${cfg.apiBase}/difficulty-adjustment`, { retries: 0 })),
      settle(getJSON(`${cfg.apiBase}/mining/blocks/rewards/24h`, { retries: 0 })),
      settle(getJSON(`${cfg.apiBase}/mining/blocks/fees/24h`, { retries: 0 })),
      settle(getJSON(`${cfg.apiBase}/historical-price?currency=USD`, { retries: 0 })),
    ]);

    const minerRevenue24h = aggregateMinerRevenue(rewards, blockFees);
    const hashrates = Array.isArray(hashrate?.hashrates) ? hashrate.hashrates : [];
    const lastHashrate = hashrates[hashrates.length - 1]?.avgHashrate ?? hashrate?.currentHashrate ?? null;
    const prices = Array.isArray(priceDoc?.prices) ? priceDoc.prices.filter(p => Number.isFinite(+p?.time)) : [];
    const lastPrice = prices.length ? prices.reduce((a, b) => (+a.time > +b.time ? a : b)) : null;

    return {
      asOf: new Date().toISOString(),
      chain: {
        blocks: info.blocks, headers: info.headers, bestBlockHash: info.bestblockhash,
        timeIso: new Date(info.time * 1000).toISOString(),
        ageMinutes: Math.round((Date.now() / 1000 - info.time) / 60),
        difficulty: r(info.difficulty, 0),
        sizeOnDiskGb: r(info.size_on_disk / 1e9, 1),
        pruned: info.pruned, verificationProgress: r(info.verificationprogress, 4),
        initialBlockDownload: info.initialblockdownload, network: info.chain,
      },
      network: network ? { connections: network.connections, subversion: network.subversion } : null,
      mempool: mempool ? {
        count: mempool.size, vsizeMb: r(mempool.bytes / 1e6, 2),
        totalFeeBtc: r(mempool.total_fee, 8), minFeeRateBtcPerKvb: r(mempool.mempoolminfee, 8),
      } : null,
      fees: {
        fastestSatVb: apiFees ? r(apiFees.fastestFee, 0) : null,
        halfHourSatVb: apiFees ? r(apiFees.halfHourFee, 0) : null,
        hourSatVb: apiFees ? r(apiFees.hourFee, 0) : null,
        economySatVb: apiFees ? r(apiFees.economyFee, 0) : null,
        minimumSatVb: apiFees ? r(apiFees.minimumFee, 0) : null,
        estimate6BlocksBtcPerKvb: feeEstimate ? r(feeEstimate.feerate, 8) : null,
      },
      mining: {
        hashrateEhs: lastHashrate == null ? null : r(+lastHashrate / 1e18, 2),
        difficulty: r(info.difficulty, 0),
        changePct: difficulty ? r(difficulty.difficultyChange, 2) : null,
        progressPct: difficulty ? r(difficulty.progressPercent, 2) : null,
        remainingBlocks: difficulty ? difficulty.remainingBlocks : null,
        retargetAtIso: difficulty && Number.isFinite(+difficulty.estimatedRetargetDate)
          ? new Date(+difficulty.estimatedRetargetDate).toISOString() : null,
        avgBlockIntervalSec: minerRevenue24h ? minerRevenue24h.avgBlockIntervalSec : null,
      },
      minerRevenue24h,
      marketRef: lastPrice ? {
        price: r(lastPrice.USD, 2), asOfIso: new Date(+lastPrice.time * 1000).toISOString(),
        note: 'prezzo di riferimento locale (mempool), non verificato on-chain',
      } : null,
    };
  },
};

function barEnd(openTime, tf) {
  if (tf === '1mo') {
    const d = new Date(openTime * 1000);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000;
  }
  return openTime + TF_STEP[tf];
}

// Controlli di coerenza sulle candele gia' scaricate. Funzione pura: nessuna rete, nessuna variabile
// d'ambiente, nessuna modifica all'array in ingresso. Non sostituisce ne' altera le candele.
export function auditCandles(candles, tf, metrics, { tolerancePct = 1 } = {}) {
  const bars = Array.isArray(candles) ? candles : [];
  const warnings = [];
  const step = TF_STEP[tf];
  const chain = metrics?.chain || {};
  const marketRef = metrics?.marketRef || null;

  const ohlcErrors = bars.filter(b => !(
    Number.isFinite(b.low) && Number.isFinite(b.high) && Number.isFinite(b.open) && Number.isFinite(b.close) &&
    b.low <= Math.min(b.open, b.close) && Math.max(b.open, b.close) <= b.high && (b.volume == null || b.volume >= 0)
  )).length;
  if (ohlcErrors) warnings.push(`audit: ${ohlcErrors} barre con OHLC incoerente`);

  let timelineErrors = 0;
  for (let i = 1; i < bars.length; i++) if (!(bars[i].time > bars[i - 1].time)) timelineErrors++;
  if (timelineErrors) warnings.push(`audit: ${timelineErrors} barre con timestamp non crescenti o duplicati`);

  const gridErrors = bars.filter(b => {
    if (tf === '1mo') {
      const d = new Date(b.time * 1000);
      return !(d.getUTCDate() === 1 && d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0);
    }
    if (!step) return false;
    if (tf === '1w') return (b.time - MONDAY_OFFSET) % step !== 0;
    return b.time % step !== 0;
  }).length;
  if (gridErrors) warnings.push(`audit: ${gridErrors} barre fuori griglia ${tf}`);

  let gaps = 0, maxGapBars = 0;
  for (let i = 1; i < bars.length; i++) {
    let missing;
    if (tf === '1mo') {
      const a = new Date(bars[i - 1].time * 1000), b = new Date(bars[i].time * 1000);
      missing = (b.getUTCFullYear() * 12 + b.getUTCMonth()) - (a.getUTCFullYear() * 12 + a.getUTCMonth()) - 1;
    } else {
      missing = Math.round((bars[i].time - bars[i - 1].time) / step) - 1;
    }
    if (missing > 0) { gaps++; maxGapBars = Math.max(maxGapBars, missing); }
  }
  if (gaps) warnings.push(`audit: ${gaps} lacune nella serie (massimo ${maxGapBars} barre mancanti)`);

  const last = bars[bars.length - 1];
  const lastBarEndIso = last ? new Date(barEnd(last.time, tf) * 1000).toISOString() : null;
  const nodeTimeMs = chain.timeIso ? Date.parse(chain.timeIso) : null;
  // Una barra ancora in corso termina ovviamente dopo l'ultimo blocco: il confronto ha senso solo
  // sulle barre chiuse, altrimenti ogni analisi intraday segnalerebbe un falso positivo.
  const lastBarClosed = last ? barEnd(last.time, tf) * 1000 <= Date.now() : false;
  const lastBarAfterNode = Boolean(last && nodeTimeMs && lastBarClosed && barEnd(last.time, tf) * 1000 > nodeTimeMs + 3600 * 1000);
  if (lastBarAfterNode) warnings.push(`audit: l'ultima barra chiusa termina dopo l'ultimo blocco noto (nodo indietro o orologio sfasato)`);
  if (last && nodeTimeMs && last.time * 1000 > nodeTimeMs + 3600 * 1000) {
    warnings.push(`audit: la fonte delle candele è avanti rispetto al nodo (barra che inizia dopo l'ultimo blocco noto)`);
  }

  if (Number.isFinite(chain.headers) && Number.isFinite(chain.blocks) && chain.headers > chain.blocks) {
    warnings.push(`audit: il nodo è indietro di ${chain.headers - chain.blocks} blocchi sulle header`);
  }
  if (Number.isFinite(chain.ageMinutes) && chain.ageMinutes > 360) {
    warnings.push(`audit: ultimo blocco del nodo vecchio di ${chain.ageMinutes} minuti`);
  }

  let priceRefDiffPct = null;
  // Il confronto ha senso solo sulla barra in corso: la chiusura di una barra gia' chiusa può stare
  // legittimamente a diversi punti percentuali dal prezzo attuale, e segnalarla sarebbe un falso positivo.
  if (!lastBarClosed && marketRef && Number.isFinite(+marketRef.price) && +marketRef.price > 0 && last && Number.isFinite(+last.close)) {
    priceRefDiffPct = r(Math.abs(+last.close / +marketRef.price - 1) * 100, 2);
    if (priceRefDiffPct > tolerancePct) {
      warnings.push(`audit: chiusura ${last.close} contro prezzo di riferimento locale ${marketRef.price}: scarto ${priceRefDiffPct}% (tolleranza ${tolerancePct}%)`);
    }
  }

  return { bars: bars.length, gaps, maxGapBars, ohlcErrors, timelineErrors, gridErrors, lastBarEndIso, lastBarAfterNode, priceRefDiffPct, warnings };
}
