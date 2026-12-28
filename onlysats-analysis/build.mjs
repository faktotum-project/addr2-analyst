import { writeFile, rename, mkdir, copyFile, readdir, rm } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserData, buildArticles, loadEntries } from './lib/articles.mjs';
import { renderArticlePage } from './lib/render.mjs';
import { renderHomePage } from './lib/home.mjs';
import { SITE_URL, renderLlmsTxt } from './lib/structured-data.mjs';

const siteDir = dirname(fileURLToPath(import.meta.url));
const pagesDir = join(siteDir, 'analisi');

async function writeAtomically(target, content) {
  const temporaryFile = `${target}.tmp`;
  await writeFile(temporaryFile, content);
  await rename(temporaryFile, target);
}

async function publishChart(source, publishedPath) {
  const from = resolve(siteDir, source);
  const to = join(siteDir, publishedPath);
  if (from !== to) await copyFile(from, to);
}

async function removeRetiredPages(articles) {
  const published = new Set(articles.map(article => `${article.id}.html`));
  const retired = (await readdir(pagesDir)).filter(name => name.endsWith('.html') && !published.has(name));
  for (const name of retired) await rm(join(pagesDir, name), { force: true });
}

const sourceFile = process.argv[2] ? resolve(process.argv[2]) : undefined;
const entries = await loadEntries(siteDir, sourceFile);
const articles = await buildArticles(entries, siteDir);
const pages = articles.map(article => [join(pagesDir, `${article.id}.html`), renderArticlePage(article, articles)]);
const home = renderHomePage(articles);

await mkdir(join(siteDir, 'assets'), { recursive: true });
await mkdir(pagesDir, { recursive: true });
for (const entry of entries) {
  await publishChart(entry.chart, `assets/${entry.id}-chart.html`);
  if (entry.cycleChart) await publishChart(entry.cycleChart, `assets/${entry.id}-cycle.html`);
}
await writeAtomically(join(siteDir, 'data.js'), `window.ONLYSATS_ARTICLES = ${JSON.stringify(articles.map(browserData))};\n`);
await writeAtomically(join(siteDir, 'llms.txt'), renderLlmsTxt(articles, SITE_URL));
for (const [path, html] of pages) await writeAtomically(path, html);
await writeAtomically(join(siteDir, 'index.html'), home);
await removeRetiredPages(articles);

console.log(`Pubblicate ${articles.length} analisi in onlysats-analysis/data.js, onlysats-analysis/analisi/ e onlysats-analysis/index.html`);
