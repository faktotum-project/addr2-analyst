// POST { ids: [...] } with "Authorization: Bearer <token>": the AES keys of the requested articles.
import { json, verifyToken } from '../../lib/pro-access.mjs';
import { loadMasterKey, articleKey } from '../../lib/seal.mjs';

const ARTICLE_ID = /^[a-z0-9-]{1,80}$/;
const MAX_IDS = 200;

export async function POST(request) {
  let master;
  try { master = loadMasterKey(); } catch { return json({ error: 'Accesso Pro non configurato.' }, 503); }
  const access = verifyToken(master, request.headers.get('authorization')?.replace(/^Bearer\s+/i, ''));
  if (!access) return json({ error: 'Codice di accesso non valido o scaduto.' }, 401);
  let ids;
  try { ({ ids } = await request.json()); } catch { ids = null; }
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_IDS || !ids.every(id => ARTICLE_ID.test(id))) {
    return json({ error: 'Elenco di articoli non valido.' }, 400);
  }
  const keys = Object.fromEntries([...new Set(ids)].map(id => [id, articleKey(master, id).toString('base64')]));
  return json({ exp: access.exp, keys });
}
