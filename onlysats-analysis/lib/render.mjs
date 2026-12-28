// Static HTML renderer for dedicated analysis pages (onlysats-analysis/analisi/<id>.html).
// Pages are complete without JavaScript: app.js and graph-light.js only draw the chart.

import { SITE_URL, pageDescription, renderJsonLd } from './structured-data.mjs';

const integer = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const decimal = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: 'always' });
const dayMonthYear = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const NOT_AVAILABLE = 'non disponibile';
const FEATURED_NEWS = 3;
const DISTANT_LEVEL_PERCENT = 40;
const DISTANT_LEVEL_NOTE = 'Livello molto distante, calcolato su reazioni passate: non indica dove andrà il prezzo.';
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
  return Number.isNaN(parsed.getTime()) ? String(fallback ?? '') : formatter.format(parsed).replace(/^1 /, '1° ');
}

const formatNewsDay = day => formatWith(dayMonth, `${day}T00:00:00Z`, day);

const percentBetween = (value, reference) => (value / reference - 1) * 100;
const describeDistance = percent => `${decimal.format(Math.abs(percent))}% ${percent < 0 ? 'sotto' : 'sopra'} la chiusura`;
const isDistantLevel = (article, level) => level != null && Math.abs(percentBetween(level, article.price)) > DISTANT_LEVEL_PERCENT;
const distanceFromClose = (article, level) => (level == null ? '' : describeDistance(percentBetween(level, article.price)));

const measurementDay = article => formatWith(dayMonthYear, article.cycle.asOf.replace(' UTC', 'Z').replace(' ', 'T'), article.cycle.asOf);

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

export function renderStoryIntro(article) {
  return `<p class="story-label"><span id="article-label">${escapeHtml(article.label)}</span> · <span id="article-month">${escapeHtml(analysedMonth(article))}</span></p>
          <h1 id="article-title">${escapeHtml(article.title)}</h1>
          <p class="story-deck" id="article-intro">${escapeHtml(article.reading.intro)}</p>
          <p class="data-note" id="data-note">${escapeHtml(describeDataMonth(article))}</p>`;
}

function renderStoryHead(article, allArticles) {
  return `<section class="story-head" aria-labelledby="article-title">
        <div class="story-heading">
          ${renderLatestNotice(article, allArticles)}
          ${renderStoryIntro(article)}
        </div>
      </section>`;
}

const splitParagraphs = body => String(body ?? '').split(/\n\s*\n/).map(paragraph => paragraph.trim()).filter(Boolean);

const renderParagraphs = body => splitParagraphs(body).map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('');

function renderSectionsHtml(sections) {
  return sections.map(section => `<section class="analysis-section"><h3>${escapeHtml(section.title)}</h3>${renderParagraphs(section.body)}</section>`).join('');
}

function renderGlossaryHtml(glossary, title) {
  if (!glossary?.length) return '';
  return `<div class="glossary"><h3>${escapeHtml(title)}</h3><dl>${glossary.map(item => `<dt>${escapeHtml(item.term)}</dt><dd>${escapeHtml(item.meaning)}</dd>`).join('')}</dl></div>`;
}

function renderReading(article) {
  return `<article class="analysis-copy" aria-labelledby="reading-title">
          <h2 id="reading-title">${escapeHtml(article.uiCopy.readingTitle)}</h2>
          <div id="article-sections">${renderSectionsHtml(article.reading.sections)}</div>
          <div id="glossary">${renderGlossaryHtml(article.reading.glossary, article.uiCopy.glossaryTitle)}</div>
        </article>`;
}

function renderFigure({ label, value, note, tone, caution }) {
  const toneClass = tone ? ` class="${tone}"` : '';
  const cautionNote = caution ? `<dd class="figure-note">${escapeHtml(caution)}</dd>` : '';
  return `<div class="figure"><dt>${escapeHtml(label)}</dt><dd${toneClass}>${escapeHtml(value)}</dd><dd class="figure-note">${escapeHtml(note)}</dd>${cautionNote}</div>`;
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
const levelFigure = (article, label, level) => ({
  label,
  value: formatPrice(article, level),
  note: distanceFromClose(article, level),
  caution: isDistantLevel(article, level) ? DISTANT_LEVEL_NOTE : null
});
const supportFigure = article => levelFigure(article, 'Zona di supporto', article.support);
const resistanceFigure = article => levelFigure(article, 'Zona di resistenza', article.resistance);

export function renderMetrics(article) {
  return `<section class="metrics" aria-label="Dati principali del mese">
        ${renderFigures([closeFigure(article), changeFigure(article), supportFigure(article), resistanceFigure(article)])}
      </section>`;
}

function describeCorridorPosition(article, positionPct) {
  const subject = `La chiusura di ${analysedMonth(article)}`;
  if (positionPct >= 100) return `${subject} è sopra la zona di resistenza.`;
  if (positionPct <= 0) return `${subject} è sotto la zona di supporto.`;
  return `${subject} è compresa tra la zona di supporto e quella di resistenza.`;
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
      ? { label: 'Media di lungo periodo', value: formatPrice(article, longTermAverage), note: `ultime 200 settimane, ${measurementDay(article)}` }
      : changeFigure(article),
    record != null && { label: 'Distanza dal record', value: formatChange(percentBetween(article.price, record)), note: `record di chiusura: ${formatPrice(article, record)}` },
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

export function renderChartSection(article, { assetBase = '../', showAverage = article.template === 'dossier' } = {}) {
  const averageLegend = showAverage && article.cycle?.wma200 != null
    ? '<span><i class="legend-dash average"></i> Media delle ultime 200 settimane</span>'
    : '';
  return `<section class="chart-section" aria-labelledby="chart-title">
        <div class="section-heading">
          <h2 id="chart-title">${escapeHtml(article.uiCopy.chartTitle)}</h2>
          <a class="chart-link" id="full-chart-link" href="${assetBase}${escapeHtml(article.chart)}" target="_blank" rel="noopener">Apri il grafico tecnico (per esperti) <span aria-hidden="true">↗</span></a>
        </div>
        <div class="chart-panel">
          <div class="chart-topline"><span id="chart-pair">Bitcoin in ${escapeHtml(unitOf(article.pair))}</span><span id="chart-period">${escapeHtml(chartPeriod(article.candles))}</span></div>
          <div class="graph-light"><svg id="price-chart" role="img" aria-label="${escapeHtml(describeChart(article))}"></svg></div>
          <div class="chart-legend"><span><i class="legend-line"></i> Prezzo</span><span><i class="legend-dash support"></i> Supporto</span><span><i class="legend-dash resistance"></i> Resistenza</span>${averageLegend}</div>
        </div>
        <p class="chart-caption">Ogni punto è il prezzo di chiusura di un mese. Il grafico tecnico aggiunge candele, indicatori e livelli annotati.</p>
      </section>`;
}

function technicalIndicators(article) {
  const { trend, momentum, volumeVsSma20, atrPct } = article;
  return [
    { name: 'RSI (14)', value: formatDecimal(momentum.rsi), meaning: 'Forza del movimento, su una scala da 0 a 100.' },
    { name: 'EMA 20', value: formatPrice(article, trend.ema20), meaning: 'Media degli ultimi 20 mesi, con più peso ai recenti.' },
    { name: 'EMA 50', value: formatPrice(article, trend.ema50), meaning: 'La stessa media su 50 mesi.' },
    { name: 'EMA 200', value: formatPrice(article, trend.ema200), meaning: 'La stessa media su 200 mesi.' },
    { name: 'ADX', value: formatDecimal(trend.adx), meaning: 'Intensità della tendenza, senza indicarne la direzione.' },
    { name: 'MACD, istogramma', value: momentum.macdHist == null ? NOT_AVAILABLE : `${formatInteger(momentum.macdHist)} ${unitOf(article.pair)}`, meaning: 'Differenza tra il MACD e la sua linea di segnale.' },
    { name: 'Volume', value: volumeVsSma20 == null ? NOT_AVAILABLE : `${decimal.format(volumeVsSma20)} volte la media`, meaning: 'Scambi del mese rispetto alla media di 20 mesi.' },
    { name: 'Oscillazioni (ATR)', value: atrPct == null ? NOT_AVAILABLE : `${formatDecimal(atrPct)}% del prezzo`, meaning: 'Ampiezza media dei movimenti di un mese.' }
  ];
}

function describeZone(article, { low, high }) {
  return low === high
    ? 'Un solo prezzo, senza una fascia attorno.'
    : `Zona da ${integer.format(low)} a ${formatPrice(article, high)}.`;
}

function levelRow(article, name, level) {
  return {
    name,
    value: formatPrice(article, level.price),
    valueNote: distanceFromClose(article, level.price),
    meaning: describeZone(article, level)
  };
}

function levelRows(article) {
  const fromHighest = levels => [...levels].sort((a, b) => b.price - a.price);
  return [
    ...fromHighest(article.levels.resistances).map(level => levelRow(article, 'Resistenza', level)),
    { name: 'Chiusura', value: formatPrice(article, article.price), meaning: `Prezzo di fine ${analysedMonth(article)}.`, highlighted: true },
    ...fromHighest(article.levels.supports).map(level => levelRow(article, 'Supporto', level))
  ];
}

function longTermRows(article) {
  const { wma200, athClose, daysSinceHalving } = article.cycle;
  return [
    wma200 != null && { name: 'Media a 200 settimane', value: formatPrice(article, wma200), meaning: 'Prezzo medio degli ultimi quattro anni circa.' },
    athClose != null && { name: 'Record di chiusura', value: formatPrice(article, athClose), meaning: 'La chiusura giornaliera più alta finora.' },
    athClose != null && { name: 'Distanza dal record', value: formatChange(percentBetween(article.price, athClose)), meaning: `Dalla chiusura di ${analysedMonth(article)}.` },
    daysSinceHalving != null && { name: 'Giorni dall\'ultimo halving', value: integer.format(daysSinceHalving), meaning: 'L\'halving dimezza i nuovi bitcoin, circa ogni quattro anni.' }
  ].filter(Boolean);
}

function renderTableRow({ name, value, meaning, valueNote, highlighted }) {
  const nameNote = meaning ? `<span class="cell-note">${escapeHtml(meaning)}</span>` : '';
  const distance = valueNote ? `<span class="cell-note">${escapeHtml(valueNote)}</span>` : '';
  return `<tr${highlighted ? ' class="highlighted"' : ''}><th scope="row">${escapeHtml(name)}${nameNote}</th><td>${escapeHtml(value)}${distance}</td></tr>`;
}

function renderDataTable({ id, caption, nameHeading, rows }) {
  return `<table class="data-table" id="${id}"><caption>${escapeHtml(caption)}</caption><thead><tr><th scope="col">${nameHeading}</th><th scope="col">Valore</th></tr></thead><tbody>${rows.map(renderTableRow).join('')}</tbody></table>`;
}

function renderTechnicalTables(article) {
  const month = analysedMonth(article);
  const indicators = renderDataTable({ id: 'indicator-table', caption: `Indicatori calcolati sulla chiusura di ${month}`, nameHeading: 'Indicatore', rows: technicalIndicators(article) });
  const levels = renderDataTable({ id: 'level-table', caption: 'Supporti e resistenze, ricavati da reazioni passate del prezzo', nameHeading: 'Livello', rows: levelRows(article) });
  const longTerm = article.cycle
    ? renderDataTable({ id: 'cycle-table', caption: `Lungo periodo, dati aggiornati: ${measurementDay(article)}`, nameHeading: 'Misura', rows: longTermRows(article) })
    : '';
  return `<div class="tech-tables"><div>${indicators}</div><div class="level-data">${levels}</div>${longTerm ? `<div>${longTerm}</div>` : ''}</div>`;
}

function renderNetworkSection(article) {
  if (!article.onchain) return '';
  const { title, body, metrics } = article.onchain;
  const table = renderDataTable({ id: 'network-table', caption: `Dati della rete Bitcoin, ${analysedMonth(article)}`, nameHeading: 'Misura', rows: metrics.map(([name, value]) => ({ name, value })) });
  return `<section class="network-section" aria-labelledby="network-title">
        <h2 id="network-title">${escapeHtml(title)}</h2>
        <div class="network-copy">${renderParagraphs(body)}</div>
        ${table}
      </section>`;
}

function renderSources(sources) {
  const uniqueSources = new Map(sources.filter(source => isSafeUrl(source.terms)).map(source => [source.attribution || source.name, source.terms]));
  const links = [...uniqueSources].map(([name, url]) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(name)}</a>`);
  return `<p class="source-note">Fonte dei dati: ${links.join(', ')}</p>`;
}

function renderTechnicalData(article) {
  const cycleLink = article.cycleChart
    ? `<a class="chart-link" id="cycle-link" href="../${escapeHtml(article.cycleChart)}" target="_blank" rel="noopener">Apri il grafico del ciclo (per esperti) <span aria-hidden="true">↗</span></a>`
    : '';
  return `<section class="tech-section" aria-labelledby="tech-title">
        <details class="tech-details" id="tech-details">
          <summary><h2 id="tech-title">${escapeHtml(article.uiCopy.asideTitle)}</h2><span class="tech-hint">Per approfondire: indicatori, livelli e lungo periodo, spiegati uno per uno</span></summary>
          ${renderTechnicalTables(article)}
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
  const renderList = listed => `<ol class="news-timeline">${listed.map(renderNewsItem).join('')}</ol>`;
  const remaining = items.slice(FEATURED_NEWS);
  const more = remaining.length ? `<details class="news-more"><summary>Altre notizie del mese</summary>${renderList(remaining)}</details>` : '';
  const intro = newsBlock.intro ? `<p class="news-intro">${escapeHtml(newsBlock.intro)}</p>` : '';
  return `<section class="news-section" aria-labelledby="news-title"><h2 id="news-title">${escapeHtml(newsBlock.title || fallbackTitle || 'Le notizie del mese')}</h2>${intro}${renderList(items.slice(0, FEATURED_NEWS))}${more}</section>`;
}

function renderArchiveCard(item, isCurrent, pageBase) {
  return `<a class="archive-card" href="${pageBase}${escapeHtml(item.id)}.html"${isCurrent ? ' aria-current="page"' : ''}><small>${escapeHtml(capitalize(analysedMonth(item)))}</small><strong>${escapeHtml(item.title)}</strong><span class="archive-card-meta">Chiusura a ${escapeHtml(formatPrice(item, item.price))}<span class="arrow" aria-hidden="true">↗</span></span></a>`;
}

const countAnalyses = count => (count === 1 ? '1 analisi' : `${count} analisi`);

export function renderArchiveSection(title, allArticles, { currentId = null, pageBase = '' } = {}) {
  return `<section id="archivio" class="archive-section" aria-labelledby="archive-title">
        <div class="section-heading"><h2 id="archive-title">${escapeHtml(title)}</h2><span class="archive-count" id="archive-count">${countAnalyses(allArticles.length)}</span></div>
        <div class="archive-grid" id="archive-grid">${allArticles.map(item => renderArchiveCard(item, item.id === currentId, pageBase)).join('')}</div>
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
    renderNetworkSection(article),
    renderTechnicalData(article),
    `<div id="news-host">${renderNewsBlockHtml(article.reading.newsBlock, article.uiCopy.newsTitle)}</div>`,
    renderArchiveSection(article.uiCopy.archiveTitle, allArticles, { currentId: article.id })
  ].filter(Boolean).join('\n      ');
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
  <script src="../theme.js"></script>
  <link rel="stylesheet" href="../style.css">
  <script type="application/ld+json">${renderJsonLd(article, SITE_URL)}</script>
  <script src="../data.js" defer></script>
  <script src="../graph-light.js" defer></script>
  <script src="../app.js" defer></script>
</head>`;
}

export function renderMasthead(base) {
  return `<header class="masthead">
      <a class="brand" href="${base}index.html" aria-label="OnlySats Analysis, pagina iniziale">
        <img class="brand-logo brand-logo--dark" src="${base}assets/onlysats-logo.png" width="453" height="307" alt="OnlySats">
        <img class="brand-logo brand-logo--light" src="${base}assets/onlysats-logo-light.png" width="453" height="307" alt="OnlySats">
        <span class="brand-sub">Analysis</span>
      </a>
      <div class="masthead-right"><span>Analisi tecniche di <strong>addr2</strong></span><a href="#archivio">Archivio</a><button class="theme-toggle" id="theme-toggle" type="button" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button></div>
    </header>`;
}

export const renderFooter = () => `<footer class="site-footer"><span><strong>OnlySats</strong> Analysis · addr2</span><p>${DISCLAIMER}</p></footer>`;

export function renderArticlePage(article, allArticles) {
  return `<!doctype html>
<html lang="it">
${renderHead(article)}
<body data-article-id="${escapeHtml(article.id)}" data-template="${escapeHtml(article.template)}">
  <a class="skip-link" href="#contenuto">Vai all'analisi</a>
  <div class="site-shell">
    ${renderMasthead('../')}

    <main id="contenuto">
      ${renderMainBody(article, allArticles)}
    </main>

    ${renderFooter()}
  </div>
  <noscript><p class="noscript">I testi e i dati sono già visibili. Per il grafico attiva JavaScript nel browser.</p></noscript>
</body>
</html>
`;
}
