// GET ?hash=<payment hash>: whether the invoice is paid and, once it is, the access token.
// Asking again for the same payment returns a token with the same expiry.
import { proConfig, lnbits, json, accessFromPayment, issueToken, isPaymentHash } from '../../lib/pro-access.mjs';
import { loadMasterKey } from '../../lib/seal.mjs';

export async function GET(request) {
  const paymentHash = new URL(request.url).searchParams.get('hash');
  if (!isPaymentHash(paymentHash)) return json({ error: 'Hash di pagamento non valido.' }, 400);
  let config, wallet, master;
  try { config = proConfig(); wallet = lnbits(); master = loadMasterKey(); } catch { return json({ error: 'Pagamenti non configurati.' }, 503); }
  let payment;
  try { payment = await wallet.getPayment(paymentHash); } catch (error) {
    console.error(error.message);
    return json({ error: 'Stato del pagamento non disponibile, riprova tra poco.' }, 502);
  }
  if (payment?.paid !== true) return json({ paid: false });
  const access = accessFromPayment(payment, config);
  if (!access) return json({ error: 'Pagamento non valido per OnlySats Pro.' }, 403);
  if (access.exp <= Date.now() / 1000) return json({ paid: true, expired: true, exp: access.exp });
  return json({ paid: true, exp: access.exp, token: issueToken(master, { paymentHash, exp: access.exp }) });
}
