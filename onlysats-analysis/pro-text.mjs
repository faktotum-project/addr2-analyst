#!/usr/bin/env node
// Edit the sealed Pro reading of an article (needs the Pro key, see lib/seal.mjs):
//   node onlysats-analysis/pro-text.mjs export <id> > /tmp/pro.json
//   node onlysats-analysis/pro-text.mjs import <id> /tmp/pro.json && node onlysats-analysis/build.mjs
// Keep the exported file outside the repository: it is the paid text in clear.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMasterKey, seal, open } from './lib/seal.mjs';

const siteDir = dirname(fileURLToPath(import.meta.url));
const contentFile = join(siteDir, 'content/articles.json');
const [command, id, file] = process.argv.slice(2);
const articles = JSON.parse(await readFile(contentFile, 'utf8'));
const entry = articles.find(article => article.id === id);
if (!entry || !['export', 'import'].includes(command) || (command === 'import' && !file)) {
  throw new Error('Uso: pro-text.mjs export <id> | pro-text.mjs import <id> <file.json>');
}
const master = loadMasterKey();
if (command === 'export') {
  process.stdout.write(JSON.stringify(entry.pro ?? open(master, id, 'pro', entry.proSealed), null, 2) + '\n');
} else {
  const pro = JSON.parse(await readFile(resolve(file), 'utf8'));
  if (!pro.intro || !pro.sections?.length) throw new Error('Il file deve contenere intro e sections.');
  entry.proSealed = seal(master, id, 'pro', pro);
  delete entry.pro;
  await writeFile(`${contentFile}.tmp`, JSON.stringify(articles, null, 2) + '\n');
  await rename(`${contentFile}.tmp`, contentFile);
  console.log(`Lettura Pro di ${id} cifrata in content/articles.json. Ora esegui build.mjs.`);
}
