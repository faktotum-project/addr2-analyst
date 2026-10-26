// Offline checks for the sealed Pro reading and the Lightning paywall API: node onlysats-analysis/pro.test.mjs
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { seal, open, articleKey, loadMasterKey } from './lib/seal.mjs';
import { issueToken, verifyToken, accessFromPayment, INVOICE_TAG } from './lib/pro-access.mjs';

const master = randomBytes(32);
const pro = { intro: 'Lettura Pro', sections: [{ title: 'Livelli', body: 'Supporto 81.725 USDT' }] };

// Envelopes open only with their article and field; the browser (WebCrypto) opens what Node sealed.
const envelope = seal(master, 'btc-1w-2026-09-14', 'pro', pro);
assert.deepEqual(open(master, 'btc-1w-2026-09-14', 'pro', envelope), pro);
assert.throws(() => open(master, 'btc-1w-2026-09-07', 'pro', envelope));
assert.throws(() => open(master, 'btc-1w-2026-09-14', 'onchain', envelope));
assert.throws(() => open(randomBytes(32), 'btc-1w-2026-09-14', 'pro', envelope));
const bytes = base64 => Uint8Array.from(Buffer.from(base64, 'base64'));
const browserKey = await crypto.subtle.importKey('raw', articleKey(master, 'btc-1w-2026-09-14'), 'AES-GCM', false, ['decrypt']);
const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(envelope.iv), additionalData: new TextEncoder().encode('btc-1w-2026-09-14:pro') }, browserKey, bytes(envelope.ct));
assert.deepEqual(JSON.parse(new TextDecoder().decode(plain)), pro);
assert.throws(() => loadMasterKey({ ONLYSATS_PRO_KEY: Buffer.alloc(16).toString('base64') }), /32 byte/);

// Tokens: valid until exp, rejected when tampered, expired or signed with another key.
const hash = 'a'.repeat(64);
const now = 1_800_000_000;
const token = issueToken(master, { paymentHash: hash, exp: now + 100 });
assert.equal(verifyToken(master, token, now).h, hash);
assert.equal(verifyToken(master, token, now + 100), null);
assert.equal(verifyToken(randomBytes(32), token, now), null);
const [body, signature] = token.split('.');
const forged = Buffer.from(JSON.stringify({ v: 1, h: hash, exp: now + 10 ** 9 })).toString('base64url');
assert.equal(verifyToken(master, `${forged}.${signature}`, now), null);
assert.equal(verifyToken(master, `${body}.${signature}.x`, now), null);

// Payments: only our paid invoices at the full price grant access, from the payment time.
const payment = (details, paid = true) => ({ paid, details: { amount: 5000 * 1000, time: now, extra: { tag: INVOICE_TAG, days: 30 }, ...details } });
assert.deepEqual(accessFromPayment(payment({}), { priceSats: 5000 }), { exp: now + 30 * 86400 });
assert.deepEqual(accessFromPayment(payment({ time: new Date(now * 1000).toISOString() }), { priceSats: 5000 }), { exp: now + 30 * 86400 });
assert.equal(accessFromPayment(payment({}, false), { priceSats: 5000 }), null);
assert.equal(accessFromPayment(payment({ amount: 4999 * 1000 }), { priceSats: 5000 }), null);
assert.equal(accessFromPayment(payment({ extra: {} }), { priceSats: 5000 }), null);

// API handlers against a fake LNbits.
Object.assign(process.env, { ONLYSATS_PRO_KEY: master.toString('base64'), LNBITS_URL: 'https://lnbits.example', LNBITS_INVOICE_KEY: 'invoice-key', ONLYSATS_PRO_PRICE_SATS: '5000', ONLYSATS_PRO_DAYS: '30' });
const invoices = new Map();
globalThis.fetch = async (url, init = {}) => {
  assert.equal(init.headers['x-api-key'], 'invoice-key');
  const path = new URL(url).pathname;
  if (init.method === 'POST' && path === '/api/v1/payments') {
    const request = JSON.parse(init.body);
    const paymentHash = randomBytes(32).toString('hex');
    invoices.set(paymentHash, { paid: false, details: { amount: request.amount * 1000, time: Math.floor(Date.now() / 1000), extra: request.extra } });
    return Response.json({ payment_hash: paymentHash, payment_request: 'lnbc50u1fake' });
  }
  const found = invoices.get(path.split('/').pop());
  return found ? Response.json(found) : new Response('{}', { status: 404 });
};
const invoiceApi = await import('./api/pro/invoice.mjs');
const statusApi = await import('./api/pro/status.mjs');
const keysApi = await import('./api/pro/keys.mjs');

assert.deepEqual(await (await invoiceApi.GET()).json(), { priceSats: 5000, days: 30 });
const created = await (await invoiceApi.POST()).json();
assert.equal(created.paymentRequest, 'lnbc50u1fake');
const status = () => statusApi.GET(new Request(`https://site.example/api/pro/status?hash=${created.paymentHash}`));
assert.deepEqual(await (await status()).json(), { paid: false });
assert.equal((await statusApi.GET(new Request('https://site.example/api/pro/status?hash=nope'))).status, 400);
invoices.get(created.paymentHash).paid = true;
const paid = await (await status()).json();
assert.ok(paid.token);
assert.equal((await (await status()).json()).exp, paid.exp);

const keysRequest = (auth, ids) => keysApi.POST(new Request('https://site.example/api/pro/keys', { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify({ ids }) }));
const keys = await (await keysRequest(`Bearer ${paid.token}`, ['btc-1w-2026-09-14'])).json();
assert.equal(keys.keys['btc-1w-2026-09-14'], articleKey(master, 'btc-1w-2026-09-14').toString('base64'));
assert.equal((await keysRequest('Bearer nope', ['btc-1w-2026-09-14'])).status, 401);
assert.equal((await keysRequest(`Bearer ${paid.token}`, ['../etc'])).status, 400);

// An incoming payment that is not a Pro invoice does not unlock anything.
const foreign = randomBytes(32).toString('hex');
invoices.set(foreign, { paid: true, details: { amount: 10 ** 9, time: now, extra: {} } });
assert.equal((await statusApi.GET(new Request(`https://site.example/api/pro/status?hash=${foreign}`))).status, 403);
console.log('OK: cifratura Pro, token e API di pagamento');
