// Pro access paid over Lightning. Invoices are created and checked through LNbits with an invoice/read key,
// which cannot spend from the wallet. A paid invoice yields a stateless access token: an HMAC-signed
// payload with the payment hash and the expiry, computed from the payment time so that asking again for
// the same payment never extends the access. The token buys article keys (lib/seal.mjs) until it expires.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { deriveKey } from './seal.mjs';

export const INVOICE_TAG = 'onlysats-pro-v1';
const HASH = /^[0-9a-f]{64}$/;

export function proConfig(env = process.env) {
  const priceSats = Number(env.ONLYSATS_PRO_PRICE_SATS || 5000);
  const days = Number(env.ONLYSATS_PRO_DAYS || 30);
  if (!Number.isInteger(priceSats) || priceSats < 1 || !Number.isInteger(days) || days < 1) {
    throw new Error('ONLYSATS_PRO_PRICE_SATS e ONLYSATS_PRO_DAYS devono essere interi positivi.');
  }
  return { priceSats, days };
}

const encode = value => Buffer.from(value).toString('base64url');
const sign = (master, body) => createHmac('sha256', deriveKey(master, 'access-token')).update(body).digest();

export function issueToken(master, { paymentHash, exp }) {
  const body = encode(JSON.stringify({ v: 1, h: paymentHash, exp }));
  return `${body}.${sign(master, body).toString('base64url')}`;
}

export function verifyToken(master, token, nowSec = Date.now() / 1000) {
  const [body, signature, extra] = String(token || '').split('.');
  if (!body || !signature || extra !== undefined) return null;
  const expected = sign(master, body);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (payload?.v !== 1 || !HASH.test(payload.h) || !Number.isFinite(payload.exp) || payload.exp <= nowSec) return null;
  return payload;
}

export const isPaymentHash = value => HASH.test(String(value || ''));

// LNbits reports the time as unix seconds (0.x) or as an ISO string (1.x).
const seconds = value => typeof value === 'number' ? value : Date.parse(value) / 1000;

// The access a payment grants, or null when it is unpaid, not one of our invoices or below the price.
export function accessFromPayment(payment, { priceSats }) {
  const details = payment?.details;
  if (payment?.paid !== true || !details) return null;
  if (details.extra?.tag !== INVOICE_TAG || !Number.isInteger(details.extra.days)) return null;
  if (!(Number(details.amount) >= priceSats * 1000)) return null;
  const paidAt = seconds(details.time);
  if (!Number.isFinite(paidAt)) return null;
  return { exp: Math.floor(paidAt + details.extra.days * 86400) };
}

export function lnbits(env = process.env, fetchImpl = fetch) {
  const base = env.LNBITS_URL?.replace(/\/$/, '');
  const key = env.LNBITS_INVOICE_KEY;
  if (!base || !key) throw new Error('LNbits non configurato: servono LNBITS_URL e LNBITS_INVOICE_KEY.');
  if (new URL(base).protocol !== 'https:' && !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base)) {
    throw new Error('LNBITS_URL deve essere HTTPS.');
  }
  const request = async (path, init = {}) => {
    const response = await fetchImpl(`${base}${path}`, {
      ...init,
      signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json', 'x-api-key': key }
    });
    if (!response.ok) throw new Error(`LNbits ${path.split('/').slice(0, 4).join('/')}: HTTP ${response.status}`);
    return response.json();
  };
  return {
    async createInvoice({ amount, memo, expiry, extra }) {
      const created = await request('/api/v1/payments', { method: 'POST', body: JSON.stringify({ out: false, amount, unit: 'sat', memo, expiry, extra }) });
      const paymentRequest = created.payment_request ?? created.bolt11;
      if (!isPaymentHash(created.payment_hash) || !/^ln/i.test(paymentRequest || '')) throw new Error('LNbits: risposta di creazione fattura non valida.');
      return { paymentHash: created.payment_hash, paymentRequest };
    },
    getPayment: paymentHash => request(`/api/v1/payments/${paymentHash}`)
  };
}

export const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
