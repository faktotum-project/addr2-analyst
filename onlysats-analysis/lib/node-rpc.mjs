// JSON-RPC client for the local Bitcoin Core node, authenticated with the node's .cookie file.
// Same variables as the btc-ta `node` provider. The cookie never appears in logs or errors.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export function nodeRpc(env = process.env) {
  const cookiePath = env.BTC_NODE_COOKIE || (env.BTC_NODE_DATADIR ? join(env.BTC_NODE_DATADIR, '.cookie') : null);
  if (!cookiePath) throw new Error('Nodo non configurato: imposta BTC_NODE_DATADIR (cartella con .cookie) oppure BTC_NODE_COOKIE.');
  const url = env.BTC_NODE_RPC || 'http://127.0.0.1:8332';
  let authorization = null;

  async function post(body) {
    authorization ??= `Basic ${Buffer.from((await readFile(cookiePath, 'utf8')).trim()).toString('base64')}`;
    const response = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(120000),
      headers: { 'content-type': 'application/json', authorization },
      body: JSON.stringify(body)
    });
    if (!response.ok && response.status !== 500) throw new Error(`RPC: HTTP ${response.status}`);
    return response.json();
  }

  const unwrap = (reply, method) => {
    if (reply.error) throw new Error(`RPC ${method}: ${reply.error.message}`);
    return reply.result;
  };

  return {
    async call(method, params = []) {
      return unwrap(await post({ jsonrpc: '1.0', id: 0, method, params }), method);
    },
    // One HTTP request for many calls; results come back in the order of `calls`.
    async batch(calls) {
      const replies = await post(calls.map(([method, params = []], id) => ({ jsonrpc: '1.0', id, method, params })));
      const byId = new Map(replies.map(reply => [reply.id, reply]));
      return calls.map(([method], id) => unwrap(byId.get(id) ?? { error: { message: 'risposta mancante' } }, method));
    }
  };
}
