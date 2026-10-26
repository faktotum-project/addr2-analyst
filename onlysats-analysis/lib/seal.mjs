// The Pro copy is published encrypted: the public repository and data.js only carry AES-256-GCM envelopes.
// Every article has its own key, derived from the master key with HKDF, so the paywall API can hand out
// one article key at a time. The AAD binds an envelope to its article id and field: an envelope moved to
// another article or field fails to decrypt. The browser opens envelopes with WebCrypto (see app.js).
import { hkdfSync, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const defaultKeyFile = join(homedir(), '.config/onlysats/pro-key');

export function loadMasterKey(env = process.env) {
  let encoded = env.ONLYSATS_PRO_KEY?.trim();
  if (!encoded) {
    try { encoded = readFileSync(env.ONLYSATS_PRO_KEY_FILE || defaultKeyFile, 'utf8').trim(); } catch {}
  }
  if (!encoded) throw new Error(`Chiave Pro mancante: imposta ONLYSATS_PRO_KEY (32 byte in base64) oppure crea ${defaultKeyFile}.`);
  const key = Buffer.from(encoded, 'base64');
  if (key.length !== 32) throw new Error('La chiave Pro deve essere di 32 byte codificati in base64.');
  return key;
}

export const deriveKey = (master, purpose) => Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), `onlysats:${purpose}`, 32));
export const articleKey = (master, id) => deriveKey(master, `article:${id}`);
const aad = (id, field) => Buffer.from(`${id}:${field}`);

export const isEnvelope = value => value?.v === 1 && typeof value.iv === 'string' && typeof value.ct === 'string';

export function seal(master, id, field, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', articleKey(master, id), iv);
  cipher.setAAD(aad(id, field));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return { v: 1, iv: iv.toString('base64'), ct: body.toString('base64') };
}

export function open(master, id, field, envelope) {
  if (!isEnvelope(envelope)) throw new Error(`Busta cifrata non valida: ${id}/${field}`);
  const body = Buffer.from(envelope.ct, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', articleKey(master, id), Buffer.from(envelope.iv, 'base64'));
  decipher.setAAD(aad(id, field));
  decipher.setAuthTag(body.subarray(-16));
  return JSON.parse(Buffer.concat([decipher.update(body.subarray(0, -16)), decipher.final()]).toString('utf8'));
}
