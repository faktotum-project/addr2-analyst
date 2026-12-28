// Static HTML renderer for dedicated analysis pages (onlysats-analysis/analisi/<id>.html).
// app.js rebuilds the same DOM in the browser: keep markup and wording aligned.
// Never embeds plaintext or sealed Pro copy.

import { SITE_URL, pageDescription, renderJsonLd } from './structured-data.mjs';

const integer = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dayMonthYear = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const NOT_AVAILABLE = 'non disponibile';
const DISCLAIMER = 'Questa pagina descrive dati già registrati, non quotazioni in tempo reale. Non prevede il prezzo e non è un consiglio di investimento.';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const isSafeUrl = url => typeof url === 'string' && /^https:\/\//.test(url);
const unitOf = pair => (pair?.endsWith('USDT') ? 'USDT' : 'USD');
const formatPrice = (article, value) => (value == null ? NOT_AVAILABLE : `${integer.format(value)} ${unitOf(article.pair)}`);
const formatDecimal = value => (value == null ? NOT_AVAILABLE : decimal.format(value).replace('-', '−'));
const formatInteger = value => integer.format(value).replace('-', '−');
const formatChange = value => `${value > 0 ? '+' : ''}${formatDecimal(value)}%`;
const capitalize = value => value.charAt(0).toUpperCase() + value.slice(1);

const analysedMonth = article => monthYear.format(new Date(article.asOf.replace(' UTC', 'Z').replace(' ', 'T')));
const candleMonth = candle => monthYear.format(new Date(candle[0] * 1000));

function formatWith(formatter, value, fallback) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(fallback ?? '') : formatter.format(parsed);
}

const formatNewsDay = day => formatWith(dayMonth, `${day}T00:00:00Z`, day);

function distanceFromClose(article, level) {
  if (level == null) return '';
  const percent = (level / article.price - 1) * 100;
  return `${decimal.format(Math.abs(percent))}% ${percent < 0 ? 'sotto' : 'sopra'} la chiusura`;
}

function describeDataMonth(article) {
  const month = analysedMonth(article);
  return article.lastBarClosed
    ? `Dati di ${month}, a mese chiuso. Pubblicata il ${formatWith(dayMonthYear, article.generatedAt, article.generatedAt)}.`
    : `Dati di ${month}, a mese ancora in corso: i valori possono cambiare.`;
}

function renderLatestNotice(article, allArticles) {
  const latest = allArticles[0];
  if (!latest || latest.id === article.id) return '';
  return `<p class="latest-notice"><a href="${escapeHtml(latest.id)}.html">Leggi l'analisi più recente: ${escapeHtml(analysedMonth(latest))}</a></p>`;
}

function renderModeCard() {
  return `<div class="reading-card">
          <span class="reading-card-label" id="mode-label">Scegli come leggere</span>
          <div class="mode-switch" role="group" aria-labelledby="mode-label">
            <button type="button" class="mode-button" data-mode="beginner" aria-pressed="true">Principiante</button>
            <button type="button" class="mode-button" data-mode="pro" aria-pressed="false">Pro <span aria-hidden="true">⚡</span></button>
          </div>
          <p id="mode-description">Parole semplici, termini spiegati e contesto per iniziare.</p>
          <p class="pro-status" id="pro-status"></p>
        </div>`;
}

function renderStoryHead(article, allArticles) {
  return `<section class="story-head story-head--${escapeHtml(article.template)}" aria-labelledby="article-title">
        <div class="story-heading">
          ${renderLatestNotice(article, allArticles)}
          <p class="story-label"><span id="article-label">${escapeHtml(article.label)}</span> · <span id="article-month">${escapeHtml(analysedMonth(article))}</span></p>
          <h1 id="article-title">${escapeHtml(article.title)}</h1>
          <p class="story-deck" id="article-intro">${escapeHtml(article.beginner.intro)}</p>
          <p class="data-note" id="data-note">${escapeHtml(describeDataMonth(article))}</p>
        </div>
        ${renderModeCard()}
      </section>`;
}

const splitParagraphs = body => String(body ?? '').split(/\n\s*\n/).map(paragraph => paragraph.trim()).filter(Boolean);

function renderSectionNews(news) {
  const items = (news ?? []).filter(item => isSafeUrl(item.url));
  if (!items.length) return '';
  return `<ul class="news-list">${items.map(item => {
    const summary = item.summary || item.text;
    return `<li><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>${summary ? `<span class="news-text">${escapeHtml(summary)}</span>` : ''}<span class="news-meta">${escapeHtml(item.source)} · ${escapeHtml(formatNewsDay(item.date))}</span></li>`;
  }).join('')}</ul>`;
}

function renderSectionsHtml(sections) {
  return sections.map(section => {
    const paragraphs = splitParagraphs(section.body).map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('');
    return `<section class="analysis-section"><h3>${escapeHtml(section.title)}</h3>${paragraphs}${renderSectionNews(section.news)}</section>`;
  }).join('');
}

function renderGlossaryHtml(glossary, title) {
  if (!glossary?.length) return '';
  return `<div class="glossary"><h3>${escapeHtml(title || 'Parole usate qui')}</h3><dl>${glossary.map(item => `<dt>${escapeHtml(item.term)}</dt><dd>${escapeHtml(item.meaning)}</dd>`).join('')}</dl></div>`;
}

function renderReading(article) {
  return `<article class="analysis-copy" aria-labelledby="reading-title">
          <h2 id="reading-title">${escapeHtml(article.uiCopy.readingTitle)}</h2>
          <div id="article-sections">${renderSectionsHtml(article.beginner.sections)}</div>
          <div id="glossary">${renderGlossaryHtml(article.beginner.glossary, article.uiCopy.glossaryTitle)}</div>
        </article>`;
}

function renderFigure({ label, value, note, tone }) {
  const toneClass = tone ? ` class="${tone}"` : '';
  return `<div class="figure"><dt>${escapeHtml(label)}</dt><dd${toneClass}>${escapeHtml(value)}</dd><dd class="figure-note">${escapeHtml(note)}</dd></div>`;
}

const renderFigures = figures => `<dl class="key-figures">${figures.map(renderFigure).join('')}</dl>`;

const closeFigure = article => ({
  label: 'Prezzo di chiusura',
  value: formatPrice(article, article.price),
  note: `fine ${analysedMonth(article)}`,
  tone: 'accent'
});
const changeFigure = article => ({
  label: 'Variazione nel mese',
  value: formatChange(article.changePct),
  note: 'rispetto al mese precedente',
  tone: article.changePct >= 0 ? 'positive' : 'negative'
});
const supportFigure = article => ({
  label: 'Zona di supporto',
  value: formatPrice(article, article.support),
  note: distanceFromClose(article, article.support)
});
const resistanceFigure = article => ({
  label: 'Zona di resistenza',
  value: formatPrice(article, article.resistance),
  note: distanceFromClose(article, article.resistance)
});

function renderMetrics(article) {
  return `<section class="metrics" aria-label="Dati principali del mese">
        ${renderFigures([closeFigure(article), changeFigure(article), supportFigure(article), resistanceFigure(article)])}
      </section>`;
}

function describeCorridorPosition(article, positionPct) {
  const subject = `La chiusura di ${analysedMonth(article)}`;
  if (positionPct >= 100) return `${subject} è sopra la zona di resistenza.`;
  if (positionPct <= 0) return `${subject} è sotto la zona di supporto.`;
  if (positionPct > 55) return `${subject} è più vicina alla resistenza che al supporto.`;
  if (positionPct < 45) return `${subject} è più vicina al supporto che alla resistenza.`;
  return `${subject} è circa a metà strada tra supporto e resistenza.`;
}

function renderCorridorTrack(article) {
  if (article.support == null || article.resistance == null || article.resistance <= article.support) return '';
  const positionPct = (article.price - article.support) / (article.resistance - article.support) * 100;
  const markerPct = Math.max(0, Math.min(100, positionPct)).toFixed(1);
  return `<p class="corridor-summary">${escapeHtml(describeCorridorPosition(article, positionPct))}</p>
        <div class="corridor-track" aria-hidden="true"><div class="corridor-marker" style="left:${markerPct}%"></div></div>`;
}

function renderLevelsCorridor(article) {
  const close = { ...closeFigure(article), note: `${formatChange(article.changePct)} nel mese` };
  return `<section class="levels-corridor" aria-label="Posizione del prezzo tra supporto e resistenza">
        ${renderCorridorTrack(article)}
        ${renderFigures([supportFigure(article), close, resistanceFigure(article)])}
      </section>`;
}

function renderHalvingProgress(article) {
  const progress = article.cycle?.halvingProgressPct;
  if (progress == null) return '';
  const width = Math.max(0, Math.min(100, progress)).toFixed(1);
  return `<div class="dossier-meter"><p>Tempo trascorso tra l'ultimo dimezzamento dell'emissione (halving) e il prossimo, stimato: ${integer.format(progress)}%</p><div class="dossier-meter-track" aria-hidden="true"><div class="dossier-meter-fill" style="width:${width}%"></div></div></div>`;
}

function renderDossierHighlights(article) {
  const record = article.cycle?.athClose;
  const longTermAverage = article.cycle?.wma200;
  const figures = [
    { ...closeFigure(article), note: `${formatChange(article.changePct)} nel mese` },
    longTermAverage != null
      ? { label: 'Media di lungo periodo', value: formatPrice(article, longTermAverage), note: 'ultime 200 settimane' }
      : changeFigure(article),
    record != null && { label: 'Distanza dal record', value: formatChange((article.price / record - 1) * 100), note: `record di chiusura: ${formatPrice(article, record)}` },
    supportFigure(article),
    resistanceFigure(article)
  ].filter(Boolean);
  return `<section class="dossier-highlights" aria-label="Dati di lungo periodo">
        ${renderFigures(figures)}
        ${renderHalvingProgress(article)}
      </section>`;
}

const chartPeriod = candles => `da ${candleMonth(candles[0])} a ${candleMonth(candles.at(-1))}`;

function describeChart(article) {
  return `Prezzo di chiusura mensile di Bitcoin ${chartPeriod(article.candles)}. Supporto ${formatPrice(article, article.support)}, resistenza ${formatPrice(article, article.resistance)}.`;
}

function renderChartSection(article) {
  const averageLegend = article.template === 'dossier' && article.cycle?.wma200 != null
    ? '<span><i class="legend-dash average"></i> Media delle ultime 200 settimane</span>'
    : '';
  return `<section class="chart-section" aria-labelledby="chart-title">
        <div class="section-heading">
          <h2 id="chart-title">${escapeHtml(article.uiCopy.chartTitle)}</h2>
          <a class="chart-link" id="full-chart-link" href="../${escapeHtml(article.chart)}" target="_blank" rel="noopener">Apri il grafico tecnico <span aria-hidden="true">↗</span></a>
        </div>
        <div class="chart-panel">
          <div class="chart-topline"><span id="chart-pair">Bitcoin in ${escapeHtml(unitOf(article.pair))}</span><span id="chart-period">${escapeHtml(chartPeriod(article.candles))}</span></div>
          <div class="canvas-wrap"><canvas id="price-chart" role="img" aria-label="${escapeHtml(describeChart(article))}"></canvas><div id="chart-tooltip" class="chart-tooltip" hidden></div></div>
          <div class="chart-legend"><span><i class="legend-line"></i> Prezzo</span><span><i class="legend-dash support"></i> Supporto</span><span><i class="legend-dash resistance"></i> Resistenza</span>${averageLegend}</div>
        </div>
        <p class="chart-caption">Ogni punto è il prezzo di chiusura di un mese. Il grafico tecnico aggiunge candele, indicatori e livelli annotati.</p>
      </section>`;
}

function technicalIndicators(article) {
  const { trend, momentum, volumeVsSma20 } = article;
  return [
    ['RSI (14)', formatDecimal(momentum.rsi), 'Forza del movimento, su una scala da 0 a 100.'],
    ['EMA 20', formatPrice(article, trend.ema20), 'Media degli ultimi 20 mesi, con più peso ai recenti.'],
    ['EMA 50', formatPrice(article, trend.ema50), 'La stessa media su 50 mesi.'],
    ['EMA 200', formatPrice(article, trend.ema200), 'La stessa media su 200 mesi.'],
    ['ADX', formatDecimal(trend.adx), 'Intensità della tendenza, senza indicarne la direzione.'],
    ['MACD, istogramma', momentum.macdHist == null ? NOT_AVAILABLE : `${formatInteger(momentum.macdHist)} ${unitOf(article.pair)}`, 'Differenza tra il MACD e la sua linea di segnale.'],
    ['Volume', volumeVsSma20 == null ? NOT_AVAILABLE : `${decimal.format(volumeVsSma20)} volte la media`, 'Scambi del mese rispetto alla media di 20 mesi.']
  ];
}

function renderIndicatorTable(article) {
  const rows = technicalIndicators(article)
    .map(([name, value, meaning]) => `<tr><th scope="row">${escapeHtml(name)}<span class="indicator-meaning">${escapeHtml(meaning)}</span></th><td>${escapeHtml(value)}</td></tr>`)
    .join('');
  return `<table class="data-table" id="indicator-table"><caption>Indicatori calcolati sulla chiusura di ${escapeHtml(analysedMonth(article))}</caption><thead><tr><th scope="col">Indicatore</th><th scope="col">Valore</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderSources(sources) {
  const uniqueSources = new Map(sources.filter(source => isSafeUrl(source.terms)).map(source => [source.attribution || source.name, source.terms]));
  const links = [...uniqueSources].map(([name, url]) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(name)}</a>`);
  return `<p class="source-note">Fonte dei dati: ${links.join(', ')}</p>`;
}

function renderTechnicalData(article) {
  const cycleLink = article.cycleChart
    ? `<a class="chart-link" id="cycle-link" href="../${escapeHtml(article.cycleChart)}" target="_blank" rel="noopener">Apri il grafico del ciclo <span aria-hidden="true">↗</span></a>`
    : '';
  return `<section class="tech-section" aria-labelledby="tech-title">
        <details class="tech-details" id="tech-details">
          <summary><h2 id="tech-title">${escapeHtml(article.uiCopy.asideTitle || 'Dati tecnici')}</h2><span class="tech-hint">Gli indicatori usati nella lettura Pro, spiegati uno per uno</span></summary>
          ${renderIndicatorTable(article)}
          <div class="onchain-panel" id="onchain-panel" hidden>
            <table class="data-table"><caption>Dati della rete Bitcoin nel periodo</caption><thead><tr><th scope="col">Misura</th><th scope="col">Valore</th></tr></thead><tbody id="onchain-list"></tbody></table>
            <p class="source-note" id="onchain-source"></p>
          </div>
        </details>
        <div class="tech-foot">${renderSources(article.sources)}${cycleLink}</div>
      </section>`;
}

function renderNewsItem(item) {
  const key = item.categoryKey || 'contesto';
  const summary = item.summary || item.text;
  const link = `href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"`;
  return `<li class="timeline-item" data-category="${escapeHtml(key)}"><time datetime="${escapeHtml(item.date)}">${escapeHtml(formatNewsDay(item.date))}</time><div class="timeline-body"><h3><a ${link}>${escapeHtml(item.title)}</a></h3>${summary ? `<p class="news-summary">${escapeHtml(summary)}</p>` : ''}<p class="news-foot"><span class="news-badge news-badge--${escapeHtml(key)}">${escapeHtml(item.category || 'Contesto')}</span><span>Fonte: ${escapeHtml(item.source)}</span></p></div></li>`;
}

export function renderNewsBlockHtml(newsBlock, fallbackTitle) {
  const items = (newsBlock?.items ?? []).filter(item => isSafeUrl(item.url));
  if (!items.length) return '';
  const intro = newsBlock.intro ? `<p class="news-intro">${escapeHtml(newsBlock.intro)}</p>` : '';
  return `<section class="news-section" aria-labelledby="news-title"><h2 id="news-title">${escapeHtml(newsBlock.title || fallbackTitle || 'Le notizie del mese')}</h2>${intro}<ol class="news-timeline">${items.map(renderNewsItem).join('')}</ol></section>`;
}

function renderArchiveCard(item, isCurrent) {
  return `<a class="archive-card" href="${escapeHtml(item.id)}.html"${isCurrent ? ' aria-current="page"' : ''}><small>${escapeHtml(capitalize(analysedMonth(item)))}</small><strong>${escapeHtml(item.title)}</strong><span class="archive-card-meta">Chiusura a ${escapeHtml(formatPrice(item, item.price))}<span class="arrow" aria-hidden="true">↗</span></span></a>`;
}

const countAnalyses = count => (count === 1 ? '1 analisi' : `${count} analisi`);

function renderArchiveSection(article, allArticles) {
  return `<section id="archivio" class="archive-section" aria-labelledby="archive-title">
        <div class="section-heading"><h2 id="archive-title">${escapeHtml(article.uiCopy.archiveTitle)}</h2><span class="archive-count" id="archive-count">${countAnalyses(allArticles.length)}</span></div>
        <div class="archive-grid" id="archive-grid">${allArticles.map(item => renderArchiveCard(item, item.id === article.id)).join('')}</div>
      </section>`;
}

const readingLayouts = {
  editorial: article => `${renderReading(article)}
      ${renderMetrics(article)}`,
  briefing: article => `<div class="briefing-deck">
        ${renderReading(article)}
        ${renderMetrics(article)}
      </div>`,
  dossier: article => `${renderReading(article)}
      ${renderDossierHighlights(article)}`,
  levels: article => `${renderReading(article)}
      ${renderLevelsCorridor(article)}`
};

function renderMainBody(article, allArticles) {
  const renderReadingLayout = readingLayouts[article.template] ?? readingLayouts.editorial;
  return [
    renderStoryHead(article, allArticles),
    renderReadingLayout(article),
    renderChartSection(article),
    renderTechnicalData(article),
    `<div id="news-host">${renderNewsBlockHtml(article.beginner.newsBlock, article.uiCopy.newsTitle)}</div>`,
    renderArchiveSection(article, allArticles)
  ].join('\n      ');
}

function renderHead(article) {
  const description = escapeHtml(pageDescription(article));
  const pageTitle = `${escapeHtml(article.title)} | OnlySats Analysis`;
  return `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0a1119">
  <meta name="description" content="${description}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${pageTitle}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${SITE_URL}/${escapeHtml(article.page)}">
  <link rel="canonical" href="${SITE_URL}/${escapeHtml(article.page)}">
  <title>${pageTitle}</title>
  <link rel="icon" type="image/png" href="../assets/favicon.png">
  <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
  <link rel="stylesheet" href="../style.css">
  <script type="application/ld+json">${renderJsonLd(article, SITE_URL)}</script>
  <script src="../data.js" defer></script>
  <script src="../assets/vendor/qrcode-generator-1.4.4.js" defer></script>
  <script src="../app.js" defer></script>
</head>`;
}

export function renderArticlePage(article, allArticles) {
  return `<!doctype html>
<html lang="it">
${renderHead(article)}
<body data-article-id="${escapeHtml(article.id)}" data-template="${escapeHtml(article.template)}" data-base="..">
  <a class="skip-link" href="#contenuto">Vai all'analisi</a>
  <div class="site-shell">
    <header class="masthead">
      <a class="brand" href="../index.html" aria-label="OnlySats Analysis, pagina iniziale">
        <img class="brand-logo" src="../assets/onlysats-logo.png" width="453" height="307" alt="OnlySats">
        <span class="brand-sub">ANALYSIS</span>
      </a>
      <div class="masthead-right"><span>Analisi tecniche di <strong>addr2</strong></span><a href="#archivio">Archivio</a></div>
    </header>

    <main id="contenuto">
      ${renderMainBody(article, allArticles)}
    </main>

    <footer class="site-footer"><span><strong>ONLYSATS</strong> ANALYSIS · addr2</span><p>${DISCLAIMER}</p></footer>
  </div>
  <noscript><p class="noscript">La lettura Principiante è già visibile. Per il grafico interattivo e la lettura Pro attiva JavaScript nel browser.</p></noscript>
</body>
</html>
`;
}
