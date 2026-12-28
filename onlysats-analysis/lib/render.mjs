// Static HTML renderer for dedicated analysis pages (onlysats-analysis/analisi/<id>.html).
// Produces 4 distinct DOM layouts (editorial, briefing, dossier, levels) and renders structured
// news as category cards (1w) or a chronological timeline (1mo). Never embeds plaintext Pro copy.

const number = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dateLong = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateShort = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short', timeZone: 'UTC' });

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const safeHttps = url => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null);
const fmtPrice = value => (value == null ? '—' : number.format(value));
const unitOf = pair => (pair?.endsWith('USDT') ? 'USDT' : 'USD');
const fullPrice = (article, value) => (value == null ? 'non disponibile' : `${fmtPrice(value)} ${unitOf(article.pair)}`);
const tfLabel = tf => (tf === '1mo' ? '1M' : String(tf).toUpperCase());

function formatIsoDate(iso) {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? String(iso || '') : dateLong.format(parsed);
}

function formatDayShort(day) {
  const parsed = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? String(day || '') : dateShort.format(parsed);
}

function renderModeCard(compact = false) {
  return `<div class="reading-card${compact ? ' reading-card--inline' : ''}" aria-label="Livello di lettura">
          <span class="reading-card-label">SCEGLI COME LEGGERE</span>
          <div class="mode-switch" role="group" aria-label="Livello di analisi">
            <button type="button" class="mode-button" data-mode="beginner" aria-pressed="true">Principiante</button>
            <button type="button" class="mode-button" data-mode="pro" aria-pressed="false">Pro <span aria-hidden="true">⚡</span></button>
          </div>
          <p id="mode-description">Parole semplici, termini spiegati e contesto per iniziare.</p>
          <p class="pro-status" id="pro-status"></p>
        </div>`;
}

function renderMetricsHtml(article, variant = 'strip') {
  const changeSign = article.changePct >= 0 ? '+' : '';
  const changeClass = article.changePct >= 0 ? 'positive' : 'negative';
  const changeText = `${changeSign}${decimal.format(article.changePct)}%`;
  const wrapClass = variant === 'grid' ? 'market-strip market-strip--grid' : 'market-strip';
  return `<section class="${wrapClass}" aria-label="Dati principali dell'analisi">
        <div class="market-item price-item"><span>PREZZO NEL REPORT</span><strong id="metric-price">${escapeHtml(fmtPrice(article.price))}</strong><small id="metric-pair">${escapeHtml(article.pair)}</small></div>
        <div class="market-item"><span>VARIAZIONE BARRA</span><strong id="metric-change" class="${changeClass}">${escapeHtml(changeText)}</strong><small id="metric-timeframe">su 1 barra ${escapeHtml(article.timeframe)}</small></div>
        <div class="market-item"><span>SUPPORTO</span><strong id="metric-support">${escapeHtml(fmtPrice(article.support))}</strong><small>zona osservata</small></div>
        <div class="market-item"><span>RESISTENZA</span><strong id="metric-resistance">${escapeHtml(fmtPrice(article.resistance))}</strong><small>zona osservata</small></div>
      </section>`;
}

function renderLevelsCorridor(article) {
  const supDist = ((1 - article.support / article.price) * 100);
  const resDist = ((article.resistance / article.price - 1) * 100);
  const span = Math.max(1e-9, article.resistance - article.support);
  const posPct = Math.max(4, Math.min(96, ((article.price - article.support) / span) * 100));
  const unit = unitOf(article.pair);
  return `<section class="levels-corridor" aria-label="Posizione del prezzo tra supporto e resistenza">
        <div class="corridor-head">
          <span class="section-index">CORRIDOIO OSSERVATO</span>
          <span class="corridor-span">Fascia ${escapeHtml(fmtPrice(article.support))} – ${escapeHtml(fmtPrice(article.resistance))} ${escapeHtml(unit)}</span>
        </div>
        <div class="corridor-track" role="img" aria-label="Prezzo a ${escapeHtml(fmtPrice(article.price))} ${escapeHtml(unit)}, al ${Math.round(posPct)}% tra supporto e resistenza">
          <div class="corridor-fill" style="width:${posPct.toFixed(1)}%"></div>
          <div class="corridor-marker" style="left:${posPct.toFixed(1)}%"><span>${escapeHtml(fmtPrice(article.price))}</span></div>
        </div>
        <div class="corridor-bounds">
          <div class="corridor-box corridor-box--support">
            <span>SUPPORTO OSSERVATO</span>
            <strong>${escapeHtml(fmtPrice(article.support))} ${escapeHtml(unit)}</strong>
            <small>−${escapeHtml(decimal.format(supDist))}% dal prezzo del report</small>
          </div>
          <div class="corridor-box corridor-box--resistance">
            <span>RESISTENZA OSSERVATA</span>
            <strong>${escapeHtml(fmtPrice(article.resistance))} ${escapeHtml(unit)}</strong>
            <small>+${escapeHtml(decimal.format(resDist))}% dal prezzo del report</small>
          </div>
        </div>
      </section>`;
}

function renderDossierHighlights(article) {
  const unit = unitOf(article.pair);
  const c = article.cycle;
  const ath = c?.athClose ?? article.rangeHigh;
  const drawdown = ath ? (article.price / ath - 1) * 100 : null;
  const progress = c?.halvingProgressPct != null
    ? Math.max(0, Math.min(100, c.halvingProgressPct))
    : (article.rangeHigh > article.rangeLow
        ? Math.max(0, Math.min(100, ((article.price - article.rangeLow) / (article.rangeHigh - article.rangeLow)) * 100))
        : 50);
  const barLabel = c?.halvingProgressPct != null
    ? `Avanzamento stimato nel ciclo halving: ${decimal.format(c.halvingProgressPct)}%`
    : `Posizione nella serie storica (${fmtPrice(article.rangeLow)} – ${fmtPrice(article.rangeHigh)} ${unit}): ${decimal.format(progress)}%`;
  const cards = [
    ['PREZZO CHIUSURA', `${fmtPrice(article.price)} ${unit}`, `${article.changePct >= 0 ? '+' : ''}${decimal.format(article.changePct)}% su 1 barra ${article.timeframe}`],
    c?.wma200 != null
      ? ['MEDIA 200 SETTIMANE', `${fmtPrice(c.wma200)} ${unit}`, `${decimal.format(c.priceTo200wMA)}× la media quadriennale`]
      : ['MINIMO SERIE', `${fmtPrice(article.rangeLow)} ${unit}`, `su ${number.format(article.bars)} barre nel report`],
    drawdown != null
      ? ['DISTANZA DAL MASSIMO', `${decimal.format(drawdown)}%`, `record chiusura ${fmtPrice(ath)} ${unit}`]
      : ['MASSIMO SERIE', `${fmtPrice(article.rangeHigh)} ${unit}`, 'picco registrato nel report'],
    ['FASCIA S1 / R1', `${fmtPrice(article.support)} / ${fmtPrice(article.resistance)}`, c?.powerLawBand ? `power law: ${c.powerLawBand}` : 'livelli osservati']
  ];
  return `<section class="dossier-highlights" aria-label="Indicatori di lungo periodo">
        <div class="dossier-kpi-row">
          ${cards.map(([k, v, sub]) => `<div class="dossier-kpi"><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong><small>${escapeHtml(sub)}</small></div>`).join('\n          ')}
        </div>
        <div class="dossier-meter">
          <div class="dossier-meter-label"><span>${escapeHtml(barLabel)}</span></div>
          <div class="dossier-meter-track"><div class="dossier-meter-fill" style="width:${progress.toFixed(1)}%"></div></div>
        </div>
      </section>`;
}

function renderChartSection(article, stepNum, compact = false) {
  const chartHref = `../${article.chart}`;
  return `<section class="chart-section${compact ? ' chart-section--compact' : ''}" aria-labelledby="chart-title">
        <div class="section-heading chart-heading">
          <div><span class="section-index">${escapeHtml(stepNum)} / ${escapeHtml(article.uiCopy.chartKicker)}</span><h2 id="chart-title">${escapeHtml(article.uiCopy.chartTitle)}</h2></div>
          <a class="chart-link" id="full-chart-link" href="${escapeHtml(chartHref)}" target="_blank" rel="noopener">Apri il grafico tecnico <span aria-hidden="true">↗</span></a>
        </div>
        <div class="chart-panel">
          <div class="chart-topline"><span id="chart-pair">${escapeHtml(article.pair)} / ${escapeHtml(tfLabel(article.timeframe))}</span><span id="chart-period">${article.candles.length} BARRE</span></div>
          <div class="canvas-wrap"><canvas id="price-chart" role="img" aria-label="Prezzo ${escapeHtml(article.pair)} nelle ultime ${article.candles.length} barre ${escapeHtml(article.timeframe)}. Supporto ${escapeHtml(fullPrice(article, article.support))}, resistenza ${escapeHtml(fullPrice(article, article.resistance))}."></canvas><div id="chart-tooltip" class="chart-tooltip" hidden></div></div>
          <div class="chart-legend"><span><i class="legend-line"></i> Prezzo</span><span><i class="legend-dash support"></i> Supporto</span><span><i class="legend-dash resistance"></i> Resistenza</span></div>
        </div>
        <p class="chart-caption">Il grafico sintetico mostra i prezzi di chiusura delle barre. <a id="chart-caption-link" href="${escapeHtml(chartHref)}" target="_blank" rel="noopener">Nel grafico tecnico completo</a> trovi candele, indicatori e livelli annotati.</p>
      </section>`;
}

function renderSectionsHtml(sections, numbered = false) {
  return sections.map((item, idx) => {
    const num = numbered ? `<span class="card-num">${String(idx + 1).padStart(2, '0')}</span>` : '';
    const legacyNews = item.news?.length
      ? `<ul class="news-list">${item.news.filter(e => safeHttps(e.url)).map(e => `<li><a href="${escapeHtml(e.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(e.title)}</a>${e.text ? `<span class="news-text">${escapeHtml(e.text)}</span>` : ''}<span class="news-meta">${escapeHtml(e.source)} · ${escapeHtml(formatDayShort(e.date))}</span></li>`).join('')}</ul>`
      : '';
    return `<section class="analysis-section">${num}<h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.body)}</p>${legacyNews}</section>`;
  }).join('\n          ');
}

function renderGlossaryHtml(glossary, title) {
  if (!glossary?.length) return '';
  return `<div class="glossary"><h3>${escapeHtml(title)}</h3><dl>${glossary.map(item => `<dt>${escapeHtml(item.term)}</dt><dd>${escapeHtml(item.meaning)}</dd>`).join('')}</dl></div>`;
}

export function renderNewsBlockHtml(newsBlock, kicker, fallbackTitle) {
  if (!newsBlock?.items?.length) return '';
  const validItems = newsBlock.items.filter(item => safeHttps(item.url));
  if (!validItems.length) return '';
  const view = newsBlock.view === 'timeline' ? 'timeline' : 'cards';
  const heading = newsBlock.title || fallbackTitle;
  const content = view === 'timeline'
    ? `<ol class="news-timeline">${validItems.map(item => {
        const key = item.categoryKey || 'contesto';
        const badge = item.category || 'Contesto';
        const summary = item.summary || item.text || '';
        const win = item.window ? `<span class="timeline-window">digest ${escapeHtml(item.window)}</span>` : '';
        return `<li class="timeline-item" data-category="${escapeHtml(key)}">
          <div class="timeline-stamp"><time datetime="${escapeHtml(item.date)}">${escapeHtml(formatDayShort(item.date))}</time>${win}</div>
          <div class="timeline-card">
            <span class="news-badge news-badge--${escapeHtml(key)}">${escapeHtml(badge)}</span>
            <h4><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a></h4>
            ${summary ? `<p class="news-summary">${escapeHtml(summary)}</p>` : ''}
            <a class="news-source-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Fonte: ${escapeHtml(item.source)} <span aria-hidden="true">↗</span></a>
          </div>
        </li>`;
      }).join('')}</ol>`
    : `<div class="news-board">${validItems.map(item => {
        const key = item.categoryKey || 'contesto';
        const badge = item.category || 'Contesto';
        const summary = item.summary || item.text || '';
        return `<article class="news-card" data-category="${escapeHtml(key)}">
          <div class="news-card-top">
            <span class="news-badge news-badge--${escapeHtml(key)}">${escapeHtml(badge)}</span>
            <time class="news-date" datetime="${escapeHtml(item.date)}">${escapeHtml(formatDayShort(item.date))}</time>
          </div>
          <h4><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a></h4>
          ${summary ? `<p class="news-summary">${escapeHtml(summary)}</p>` : ''}
          <div class="news-card-foot"><a class="news-source-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.source)} <span aria-hidden="true">↗</span></a></div>
        </article>`;
      }).join('')}</div>`;

  return `<section class="news-section news-section--${view}" aria-labelledby="news-title">
        <div class="section-heading">
          <div><span class="section-index">${escapeHtml(kicker)}</span><h2 id="news-title">${escapeHtml(heading)}</h2></div>
          <span class="news-view-tag">${view === 'timeline' ? 'TIMELINE MENSILE' : 'PER CATEGORIA'}</span>
        </div>
        ${newsBlock.intro ? `<p class="news-intro">${escapeHtml(newsBlock.intro)}</p>` : ''}
        ${content}
      </section>`;
}

function renderAsideHtml(article) {
  const metrics = [
    ['RSI (14)', decimal.format(article.momentum.rsi)],
    ['EMA 20', fullPrice(article, article.trend.ema20)],
    ['EMA 50', fullPrice(article, article.trend.ema50)],
    ['EMA 200', fullPrice(article, article.trend.ema200)],
    ['ADX', decimal.format(article.trend.adx)],
    ['MACD istogramma', number.format(article.momentum.macdHist)],
    ['Volume / media 20', `${decimal.format(article.volumeVsSma20)}×`]
  ];
  const cycleLink = article.cycleChart
    ? `<a class="cycle-link" id="cycle-link" href="../${escapeHtml(article.cycleChart)}" target="_blank" rel="noopener">Apri il grafico del ciclo <span aria-hidden="true">↗</span></a>`
    : `<a class="cycle-link" id="cycle-link" href="#" target="_blank" rel="noopener" hidden>Apri il grafico del ciclo <span aria-hidden="true">↗</span></a>`;
  return `<aside class="context-panel" aria-label="Dati e fonti">
          <span class="section-index">${escapeHtml(article.uiCopy.asideKicker)}</span>
          <dl class="indicator-list" id="indicator-list">${metrics.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl>
          <div class="onchain-panel" id="onchain-panel" hidden>
            <p class="source-title">On-chain del periodo</p>
            <dl class="indicator-list" id="onchain-list"></dl>
            <p class="source-caveat" id="onchain-source"></p>
          </div>
          <div class="context-divider"></div>
          <p class="source-title">Fonti dei dati</p>
          <ul class="source-list" id="source-list">${article.sources.map(s => `<li><a href="${escapeHtml(s.terms)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.attribution || s.name)}</a></li>`).join('')}</ul>
          <p class="source-caveat" id="source-caveat">Valori riferiti allo snapshot indicato. Le candele e gli indicatori possono cambiare fino alla chiusura della barra.</p>
          ${cycleLink}
        </aside>`;
}

function renderReadingHtml(article, stepNum, numbered = false) {
  return `<article class="analysis-copy${numbered ? ' analysis-copy--cards' : ''}" aria-labelledby="reading-title">
          <span class="section-index">${escapeHtml(stepNum)} / ${escapeHtml(article.uiCopy.readingKicker)}</span>
          <h2 id="reading-title">${escapeHtml(article.uiCopy.readingTitle)}</h2>
          <div id="article-sections">${renderSectionsHtml(article.beginner.sections, numbered)}</div>
          <div id="glossary">${renderGlossaryHtml(article.beginner.glossary, article.uiCopy.glossaryTitle)}</div>
        </article>`;
}

function renderTimeframeNav(article, allArticles) {
  const latest = allArticles[0];
  const isLatest = latest && latest.id === article.id;
  const latestLink = latest
    ? `<a class="tf-link" href="${escapeHtml(`${latest.id}.html`)}" aria-current="${isLatest ? 'page' : 'false'}" aria-label="Apri l'analisi mensile più recente">1M · ULTIMA</a>`
    : '';
  return `<nav class="timeframe-nav" aria-label="Orizzonte dell'analisi"><span>REPORT MENSILE · LUNGO PERIODO</span><div id="timeframe-options">${latestLink}</div><span class="template-pill">${escapeHtml(article.uiCopy.templateLabel)}</span></nav>`;
}

function renderArchiveSection(article, allArticles, stepNum) {
  const cards = allArticles.map(item => {
    const active = item.id === article.id;
    const date = formatIsoDate(item.generatedAt);
    return `<a class="archive-card" href="${escapeHtml(`${item.id}.html`)}" aria-current="${active ? 'page' : 'false'}">
            <small>${escapeHtml(tfLabel(item.timeframe))} · ${escapeHtml(date)}</small>
            <strong>${escapeHtml(item.title)}</strong>
            <span class="archive-card-meta">${escapeHtml(item.uiCopy?.templateLabel || item.label)}<span class="arrow" aria-hidden="true">↗</span></span>
          </a>`;
  }).join('\n          ');
  return `<section id="archivio" class="archive-section" aria-labelledby="archive-title">
        <div class="section-heading"><div><span class="section-index">${escapeHtml(stepNum)} / ARCHIVIO</span><h2 id="archive-title">${escapeHtml(article.uiCopy.archiveTitle)}</h2></div><span class="archive-count" id="archive-count">${allArticles.length} ANALISI</span></div>
        <div class="archive-grid" id="archive-grid">${cards}</div>
      </section>`;
}

function renderMainBody(article, allArticles) {
  const stamp = article.asOf.replace(' UTC', '').replace(' ', ' · ');
  const snapshotText = `Dati al ${stamp} UTC · ${article.lastBarClosed ? 'barra chiusa' : 'barra in corso'} · snapshot, non quotazione in tempo reale`;
  const dateText = formatIsoDate(article.generatedAt);
  const newsKicker = `03 / ${article.uiCopy.newsKicker}`;
  const newsHost = `<div id="news-host">${renderNewsBlockHtml(article.beginner.newsBlock, newsKicker, article.uiCopy.newsTitle)}</div>`;
  const archiveStep = article.beginner.newsBlock?.items?.length ? '04' : '03';

  if (article.template === 'briefing') {
    return `${renderTimeframeNav(article, allArticles)}
      <section class="story-head story-head--briefing" aria-labelledby="article-title">
        <div class="story-heading">
          <p class="eyebrow"><span class="eyebrow-line" aria-hidden="true"></span><span id="article-label">${escapeHtml(article.label)}</span><span class="eyebrow-dot" aria-hidden="true">·</span><span id="article-date">${escapeHtml(dateText)}</span></p>
          <h1 id="article-title">${escapeHtml(article.title)}</h1>
          <p class="story-deck" id="article-intro">${escapeHtml(article.beginner.intro)}</p>
          <p class="snapshot-note"><span class="snapshot-icon" aria-hidden="true">◷</span><span id="snapshot-note">${escapeHtml(snapshotText)}</span></p>
          ${renderModeCard(true)}
        </div>
        ${renderMetricsHtml(article, 'grid')}
      </section>
      <div class="briefing-deck">
        ${renderChartSection(article, '01', true)}
        ${renderAsideHtml(article)}
      </div>
      <div class="briefing-reading">
        ${renderReadingHtml(article, '02', true)}
      </div>
      ${newsHost}
      ${renderArchiveSection(article, allArticles, archiveStep)}`;
  }

  if (article.template === 'dossier') {
    return `${renderTimeframeNav(article, allArticles)}
      <section class="story-head story-head--dossier" aria-labelledby="article-title">
        <div class="story-heading">
          <p class="eyebrow"><span class="eyebrow-line" aria-hidden="true"></span><span id="article-label">${escapeHtml(article.label)}</span><span class="eyebrow-dot" aria-hidden="true">·</span><span id="article-date">${escapeHtml(dateText)}</span></p>
          <h1 id="article-title">${escapeHtml(article.title)}</h1>
          <p class="story-deck" id="article-intro">${escapeHtml(article.beginner.intro)}</p>
          <p class="snapshot-note"><span class="snapshot-icon" aria-hidden="true">◷</span><span id="snapshot-note">${escapeHtml(snapshotText)}</span></p>
        </div>
        ${renderModeCard(true)}
      </section>
      ${renderDossierHighlights(article)}
      <div class="reading-grid reading-grid--dossier">
        ${renderReadingHtml(article, '01', false)}
        ${renderAsideHtml(article)}
      </div>
      ${renderChartSection(article, '02', false)}
      ${newsHost}
      ${renderArchiveSection(article, allArticles, archiveStep)}`;
  }

  if (article.template === 'levels') {
    return `${renderTimeframeNav(article, allArticles)}
      <section class="story-head story-head--levels" aria-labelledby="article-title">
        <div class="story-heading">
          <p class="eyebrow"><span class="eyebrow-line" aria-hidden="true"></span><span id="article-label">${escapeHtml(article.label)}</span><span class="eyebrow-dot" aria-hidden="true">·</span><span id="article-date">${escapeHtml(dateText)}</span></p>
          <h1 id="article-title">${escapeHtml(article.title)}</h1>
          <p class="story-deck" id="article-intro">${escapeHtml(article.beginner.intro)}</p>
          <p class="snapshot-note"><span class="snapshot-icon" aria-hidden="true">◷</span><span id="snapshot-note">${escapeHtml(snapshotText)}</span></p>
        </div>
        ${renderModeCard(false)}
      </section>
      ${renderLevelsCorridor(article)}
      ${renderChartSection(article, '01', false)}
      <div class="reading-grid reading-grid--reversed">
        ${renderAsideHtml(article)}
        ${renderReadingHtml(article, '02', false)}
      </div>
      ${newsHost}
      ${renderArchiveSection(article, allArticles, archiveStep)}`;
  }

  // Default: editorial
  return `${renderTimeframeNav(article, allArticles)}
      <section class="story-head story-head--editorial" aria-labelledby="article-title">
        <div class="story-heading">
          <p class="eyebrow"><span class="eyebrow-line" aria-hidden="true"></span><span id="article-label">${escapeHtml(article.label)}</span><span class="eyebrow-dot" aria-hidden="true">·</span><span id="article-date">${escapeHtml(dateText)}</span></p>
          <h1 id="article-title">${escapeHtml(article.title)}</h1>
          <p class="story-deck" id="article-intro">${escapeHtml(article.beginner.intro)}</p>
          <p class="snapshot-note"><span class="snapshot-icon" aria-hidden="true">◷</span><span id="snapshot-note">${escapeHtml(snapshotText)}</span></p>
        </div>
        ${renderModeCard(false)}
      </section>
      ${renderMetricsHtml(article, 'strip')}
      ${renderChartSection(article, '01', false)}
      <div class="reading-grid">
        ${renderReadingHtml(article, '02', false)}
        ${renderAsideHtml(article)}
      </div>
      ${newsHost}
      ${renderArchiveSection(article, allArticles, archiveStep)}`;
}

export function renderArticlePage(article, allArticles) {
  const description = article.beginner.intro.slice(0, 220);
  return `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0a1119">
  <meta name="description" content="${escapeHtml(description)}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapeHtml(article.title)} — OnlySats Analysis">
  <meta property="og:description" content="${escapeHtml(description)}">
  <title>${escapeHtml(article.title)} — OnlySats Analysis</title>
  <link rel="icon" type="image/png" href="../assets/favicon.png">
  <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
  <link rel="stylesheet" href="../style.css">
  <script src="../data.js" defer></script>
  <script src="../assets/vendor/qrcode-generator-1.4.4.js" defer></script>
  <script src="../app.js" defer></script>
</head>
<body data-article-id="${escapeHtml(article.id)}" data-template="${escapeHtml(article.template)}" data-base="..">
  <a class="skip-link" href="#contenuto">Vai all'analisi</a>
  <div class="site-shell">
    <header class="masthead">
      <a class="brand" href="../index.html" aria-label="OnlySats Analysis, pagina iniziale">
        <img class="brand-logo" src="../assets/onlysats-logo.png" width="453" height="307" alt="OnlySats">
        <span class="brand-sub">ANALYSIS</span>
      </a>
      <div class="masthead-right"><span>Analisi tecniche di <strong>addr2</strong></span><a href="#archivio">Archivio <span aria-hidden="true">↗</span></a></div>
    </header>

    <main id="contenuto">
      ${renderMainBody(article, allArticles)}
    </main>

    <footer class="site-footer"><span><strong>ONLYSATS</strong> ANALYSIS · addr2</span><p>Analisi informative basate su snapshot datati. I livelli sono osservazioni tecniche, non previsioni o consigli di investimento.</p></footer>
  </div>
  <noscript><p class="noscript">Il testo Principiante è già visibile; per il grafico interattivo e la lettura Pro attiva JavaScript nel browser.</p></noscript>
</body>
</html>
`;
}
