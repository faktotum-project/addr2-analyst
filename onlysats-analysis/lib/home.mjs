// Static HTML renderer for the home page (onlysats-analysis/index.html), written by build.mjs.
// The whole page comes from the published analyses: app.js only adds the chart and the notice for retired links.
import { renderArchiveSection, renderChartSection, renderFooter, renderMasthead, renderMetrics, renderStoryIntro, escapeHtml } from './render.mjs';

const DESCRIPTION = 'OnlySats Analysis: report mensile di Bitcoin sul lungo periodo curato da addr2, in italiano: una lettura in parole semplici, i grafici e i dati tecnici spiegati.';

function renderHomeHead(latest) {
  return `<section class="story-head" aria-labelledby="article-title">
        <div class="story-heading">
          ${renderStoryIntro(latest)}
          <div class="home-cta-row">
            <a class="home-cta" id="open-featured-link" href="${escapeHtml(latest.page)}">Leggi l'analisi completa</a>
            <a class="home-cta-secondary" href="#archivio">Tutte le analisi</a>
          </div>
        </div>
      </section>`;
}

export function renderHomePage(orderedArticles) {
  const [latest] = orderedArticles;
  if (!latest) throw new Error('Nessuna analisi da mostrare nella home.');
  return `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0a1119">
  <meta name="description" content="${DESCRIPTION}">
  <title>OnlySats Analysis — analisi Bitcoin di addr2</title>
  <link rel="icon" type="image/png" href="assets/favicon.png">
  <link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
  <script src="theme.js"></script>
  <link rel="stylesheet" href="style.css">
  <link rel="alternate" type="text/plain" href="llms.txt" title="Elenco delle analisi in formato testo">
  <script src="comet-text.js" defer></script>
  <script src="data.js" defer></script>
  <script src="graph-light.js" defer></script>
  <script src="app.js" defer></script>
</head>
<body data-page="home" data-featured-id="${escapeHtml(latest.id)}">
  <a class="skip-link" href="#contenuto">Vai alle analisi</a>
  <div class="site-shell">
    ${renderMasthead('')}

    <main id="contenuto">
      <p class="retired-notice" id="retired-notice" role="status"></p>
      ${renderHomeHead(latest)}
      ${renderMetrics(latest)}
      ${renderChartSection(latest, { assetBase: '', showAverage: false })}
      ${renderArchiveSection('Tutte le analisi', orderedArticles, { pageBase: 'analisi/' })}
    </main>

    ${renderFooter()}
  </div>
  <noscript><p class="noscript">I testi e i dati sono già visibili. Per il grafico attiva JavaScript nel browser. Puoi anche aprire l'<a href="llms.txt">elenco delle analisi in formato testo</a>.</p></noscript>
</body>
</html>
`;
}
