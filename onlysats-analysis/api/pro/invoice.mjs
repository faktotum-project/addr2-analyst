// GET: price and duration of the Pro pass. POST: a new Lightning invoice for it.
import { proConfig, lnbits, json, INVOICE_TAG } from '../../lib/pro-access.mjs';

const INVOICE_EXPIRY_SEC = 900;

export function GET() {
  try { return json(proConfig()); } catch { return json({ error: 'Pagamenti non configurati.' }, 503); }
}

export async function POST() {
  let config, wallet;
  try { config = proConfig(); wallet = lnbits(); } catch { return json({ error: 'Pagamenti non configurati.' }, 503); }
  try {
    const invoice = await wallet.createInvoice({
      amount: config.priceSats,
      memo: `OnlySats Analysis Pro · ${config.days} giorni`,
      expiry: INVOICE_EXPIRY_SEC,
      extra: { tag: INVOICE_TAG, days: config.days }
    });
    return json({ ...invoice, ...config, expiresInSec: INVOICE_EXPIRY_SEC });
  } catch (error) {
    console.error(error.message);
    return json({ error: 'Impossibile creare la fattura, riprova tra poco.' }, 502);
  }
}
