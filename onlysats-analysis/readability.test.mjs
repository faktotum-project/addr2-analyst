// Offline readability checks for the published readings and network sections: node onlysats-analysis/readability.test.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { figures, networkReadabilityProblems, readabilityProblems } from './lib/readability.mjs';

const dir = dirname(fileURLToPath(import.meta.url));

assert.deepEqual(figures('Il 30 novembre 2026 valeva 59.585 USDT, nel 2024 il 7,2% in meno.'), ['59.585', '7,2']);
const clean = { title: 'Bitcoin scende', intro: 'Bitcoin ha chiuso in calo.', sections: [1, 2, 3].map(() => ({ title: 'Titolo', body: 'Testo breve.' })) };
assert.deepEqual(readabilityProblems(clean), []);
assert.equal(readabilityProblems({ ...clean, intro: 'La barra del 2026-10-01 vale 1, 2, 3 e 4.' }).length, 3);

const manyFigures = { ...clean, intro: 'Vale 1, 2 e 3.', sections: [4, 7, 10].map(n => ({ title: 'Titolo', body: `Vale ${n}, ${n + 1} e ${n + 2}.` })) };
assert.deepEqual(readabilityProblems(manyFigures), ['12 numeri in tutto il testo, massimo 8']);

const network = { title: 'Rete', body: 'Sono arrivati 4.476 blocchi.\n\nPiù del previsto.' };
assert.deepEqual(networkReadabilityProblems(network), []);
assert.deepEqual(networkReadabilityProblems({ ...network, body: 'Vale 1, 2 e 3.\n\nVale 4, 5 e 6.\n\nVale 7.\n\nFine.' }), ['7 numeri in tutto il testo, massimo 6', '4 paragrafi, massimo 3']);
assert.equal(networkReadabilityProblems({ ...network, body: 'Hashrate stabile e set UTXO in calo.' }).length, 2);

const articles = JSON.parse(await readFile(join(dir, 'content/articles.json'), 'utf8'));
const failures = articles.flatMap(({ id, title, reading, onchain }) => [
  ...readabilityProblems({ title, ...reading }),
  ...(onchain ? networkReadabilityProblems(onchain) : [])
].map(problem => `${id}: ${problem}`));
assert.deepEqual(failures, []);
console.log(`OK: ${articles.length} letture e ${articles.filter(article => article.onchain).length} sezioni rete entro i limiti di leggibilità`);
