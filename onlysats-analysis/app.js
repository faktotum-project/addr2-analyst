(() => {
  const articles = window.ONLYSATS_ARTICLES || [];
  if (!articles.length) return;

  const $ = id => document.getElementById(id);
  const number = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
  const monthYear = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const shortMonthYear = new Intl.DateTimeFormat('it-IT', { month: 'short', year: 'numeric', timeZone: 'UTC' });

  const pageArticleId = document.body.dataset.articleId || null;
  const isHome = !pageArticleId;
  const findArticle = id => articles.find(article => article.id === id);

  // Old Telegram links look like index.html#<id>: open the dedicated page, or say that the analysis was retired.
  function followArticleHash() {
    const hashId = location.hash.slice(1);
    const linked = findArticle(hashId);
    if (linked) {
      location.replace(linked.page);
      return;
    }
    const isArticleId = /^btc-[a-z0-9]+-\d{4}-\d{2}-\d{2}/.test(hashId);
    const kind = hashId.startsWith('btc-1w-') ? 'Questa analisi settimanale' : 'Questa analisi';
    $('retired-notice').textContent = isArticleId ? `${kind} non è più pubblicata. Qui trovi l'ultima analisi mensile.` : '';
  }

  const current = findArticle(pageArticleId || document.body.dataset.featuredId) || articles[0];
  const template = document.body.dataset.template || 'editorial';

  const chartCanvas = $('price-chart');
  const chartWrap = chartCanvas?.parentElement || null;
  const tooltip = $('chart-tooltip');
  let hoverIndex = -1;

  const node = (tag, className, value) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  };
  const price = value => value == null ? '—' : number.format(value);
  const unit = article => article.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const fullPrice = (article, value) => value == null ? 'non disponibile' : `${price(value)} ${unit(article)}`;
  const candleMonth = candle => monthYear.format(new Date(candle[0] * 1000));

  // Moves axis labels apart when two levels are almost at the same height.
  function spreadLabels(labels, minGap, top, bottom) {
    const placed = labels.map(label => ({ ...label, labelY: Math.max(top, Math.min(bottom, label.y)) })).sort((a, b) => a.labelY - b.labelY);
    for (let index = 1; index < placed.length; index++) {
      placed[index].labelY = Math.max(placed[index].labelY, placed[index - 1].labelY + minGap);
    }
    for (let index = placed.length - 1, limit = bottom; index >= 0; index--, limit -= minGap) {
      placed[index].labelY = Math.min(placed[index].labelY, limit);
    }
    return placed;
  }

  function roundTicks(min, max) {
    const roughStep = (max - min) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const step = [1, 2, 2.5, 5, 10].map(factor => factor * magnitude).find(candidate => candidate >= roughStep);
    const ticks = [];
    for (let tick = Math.ceil(min / step) * step; tick <= max; tick += step) ticks.push(tick);
    return ticks;
  }

  function drawChart() {
    if (!current || !chartCanvas || !chartWrap) return;
    const bounds = chartWrap.getBoundingClientRect();
    const width = Math.max(300, bounds.width);
    const height = Math.max(240, bounds.height);
    const dpr = window.devicePixelRatio || 1;
    chartCanvas.width = Math.round(width * dpr);
    chartCanvas.height = Math.round(height * dpr);
    const ctx = chartCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const rows = current.candles;
    const prices = rows.map(row => row[1]);
    const wma = template === 'dossier' ? current.longTermAverage : null;
    const extra = wma != null ? [wma] : [];
    const low = Math.min(...prices, current.support, current.resistance, ...extra);
    const high = Math.max(...prices, current.support, current.resistance, ...extra);
    const padding = Math.max(1, (high - low) * .09);
    const yMin = Math.max(0, low - padding);
    const yMax = high + padding;
    const left = width < 520 ? 8 : 20;
    const right = 80;
    const top = 16;
    const bottom = 32;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const x = index => left + index / (rows.length - 1) * plotWidth;
    const y = value => top + (yMax - value) / (yMax - yMin) * plotHeight;
    chartCanvas._chartGeometry = { left, right, plotWidth, rows };

    const styles = {
      editorial: { line: '#77d3c5', fillTop: 'rgba(119,211,197,.22)', fillBot: 'rgba(119,211,197,0)', grid: '#273845' },
      briefing: { line: '#86e3d4', fillTop: 'rgba(134,227,212,.14)', fillBot: 'rgba(134,227,212,0)', grid: '#233646' },
      dossier: { line: '#f1a15a', fillTop: 'rgba(241,161,90,.20)', fillBot: 'rgba(241,161,90,0)', grid: '#2d3a46' },
      levels: { line: '#77d3c5', fillTop: 'rgba(119,211,197,.15)', fillBot: 'rgba(119,211,197,0)', grid: '#263744' }
    }[template] || { line: '#77d3c5', fillTop: 'rgba(119,211,197,.22)', fillBot: 'rgba(119,211,197,0)', grid: '#273845' };

    // Template-specific backdrop bands before grid.
    if (template === 'levels') {
      const ySup = y(current.support);
      const yRes = y(current.resistance);
      ctx.fillStyle = 'rgba(110,158,195,.09)';
      ctx.fillRect(left, ySup, plotWidth, Math.max(0, height - bottom - ySup));
      ctx.fillStyle = 'rgba(241,161,90,.09)';
      ctx.fillRect(left, top, plotWidth, Math.max(0, yRes - top));
    } else if (template === 'dossier') {
      const yLow = y(Math.min(...prices));
      const yHigh = y(Math.max(...prices));
      ctx.fillStyle = 'rgba(241,161,90,.045)';
      ctx.fillRect(left, yHigh, plotWidth, Math.max(0, yLow - yHigh));
    }

    const levels = [
      { value: current.support, name: 'Supporto', color: '#6e9ec3', dash: [6, 5] },
      { value: current.resistance, name: 'Resistenza', color: '#f1a15a', dash: [6, 5] }
    ];
    if (wma != null) levels.push({ value: wma, name: 'Media', color: '#9fb4c7', dash: [3, 4] });
    const labelGap = 16;
    const labelledLevels = spreadLabels(levels.map(level => ({ ...level, y: y(level.value) })), labelGap, top, height - bottom);

    ctx.font = '13px system-ui';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = styles.grid;
    ctx.fillStyle = '#a1adb7';
    ctx.lineWidth = 1;
    for (const tick of roundTicks(yMin, yMax)) {
      const yy = y(tick);
      ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(width - right, yy); ctx.stroke();
      if (labelledLevels.some(level => Math.abs(level.labelY - yy) < labelGap)) continue;
      ctx.fillText(price(tick), width - right + 8, yy);
    }
    const dateSteps = width < 520 ? 2 : 3;
    for (let step = 0; step <= dateSteps; step++) {
      const xx = left + step * plotWidth / dateSteps;
      ctx.beginPath(); ctx.moveTo(xx, top); ctx.lineTo(xx, height - bottom); ctx.stroke();
      const index = Math.round(step * (rows.length - 1) / dateSteps);
      ctx.textAlign = step === 0 ? 'left' : step === dateSteps ? 'right' : 'center';
      ctx.fillText(shortMonthYear.format(new Date(rows[index][0] * 1000)), xx, height - 12);
    }
    ctx.textAlign = 'left';

    // Briefing template draws subtle month-to-month return ticks along the baseline.
    if (template === 'briefing' && rows.length > 2) {
      const deltas = rows.map((row, idx) => idx ? (row[1] - rows[idx - 1][1]) / Math.max(1, rows[idx - 1][1]) : 0);
      const maxDelta = Math.max(0.01, ...deltas.map(Math.abs));
      const barBase = height - bottom;
      const barMaxH = plotHeight * 0.18;
      const stepW = Math.max(1, plotWidth / rows.length * 0.65);
      deltas.forEach((d, idx) => {
        if (!idx) return;
        const bh = (Math.abs(d) / maxDelta) * barMaxH;
        ctx.fillStyle = d >= 0 ? 'rgba(119,211,197,.26)' : 'rgba(220,141,132,.26)';
        ctx.fillRect(x(idx) - stepW / 2, barBase - bh, stepW, bh);
      });
    }

    for (const level of labelledLevels) {
      ctx.save();
      ctx.setLineDash(level.dash);
      ctx.strokeStyle = level.color;
      ctx.globalAlpha = .88;
      ctx.beginPath(); ctx.moveTo(left, level.y); ctx.lineTo(width - right, level.y); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = level.color;
      ctx.fillText(level.name, width - right + 8, level.labelY);
    }

    const gradient = ctx.createLinearGradient(0, top, 0, height - bottom);
    gradient.addColorStop(0, styles.fillTop);
    gradient.addColorStop(1, styles.fillBot);
    ctx.beginPath();
    if (template === 'briefing') {
      rows.forEach((row, index) => {
        if (!index) ctx.moveTo(x(index), y(row[1]));
        else { ctx.lineTo(x(index), y(rows[index - 1][1])); ctx.lineTo(x(index), y(row[1])); }
      });
    } else {
      rows.forEach((row, index) => index ? ctx.lineTo(x(index), y(row[1])) : ctx.moveTo(x(index), y(row[1])));
    }
    ctx.lineTo(x(rows.length - 1), height - bottom);
    ctx.lineTo(left, height - bottom);
    ctx.closePath(); ctx.fillStyle = gradient; ctx.fill();

    ctx.beginPath();
    if (template === 'briefing') {
      rows.forEach((row, index) => {
        if (!index) ctx.moveTo(x(index), y(row[1]));
        else { ctx.lineTo(x(index), y(rows[index - 1][1])); ctx.lineTo(x(index), y(row[1])); }
      });
    } else {
      rows.forEach((row, index) => index ? ctx.lineTo(x(index), y(row[1])) : ctx.moveTo(x(index), y(row[1])));
    }
    ctx.strokeStyle = styles.line; ctx.lineWidth = template === 'dossier' ? 2.5 : 2.15; ctx.lineJoin = 'round'; ctx.stroke();

    const selected = hoverIndex >= 0 ? hoverIndex : rows.length - 1;
    const xx = x(selected), yy = y(rows[selected][1]);
    if (hoverIndex >= 0) {
      ctx.setLineDash([4, 4]); ctx.strokeStyle = '#91a4b0'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xx, top); ctx.lineTo(xx, height - bottom); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.beginPath(); ctx.arc(xx, yy, 4.8, 0, Math.PI * 2); ctx.fillStyle = '#0a1119'; ctx.fill();
    ctx.beginPath(); ctx.arc(xx, yy, 3.2, 0, Math.PI * 2); ctx.fillStyle = styles.line; ctx.fill();
  }

  if (chartCanvas && tooltip) {
    chartCanvas.addEventListener('pointermove', event => {
      if (!current || !chartCanvas._chartGeometry) return;
      const rect = chartCanvas.getBoundingClientRect();
      const { left, plotWidth, rows } = chartCanvas._chartGeometry;
      hoverIndex = Math.max(0, Math.min(rows.length - 1, Math.round(((event.clientX - rect.left - left) / plotWidth) * (rows.length - 1))));
      const row = rows[hoverIndex];
      tooltip.replaceChildren(
        node('strong', '', fullPrice(current, row[1])),
        node('span', '', candleMonth(row))
      );
      tooltip.hidden = false;
      drawChart();
    });
    chartCanvas.addEventListener('pointerleave', () => { hoverIndex = -1; tooltip.hidden = true; drawChart(); });
  }

  if (chartWrap) {
    if ('ResizeObserver' in window) new ResizeObserver(drawChart).observe(chartWrap);
    else window.addEventListener('resize', drawChart);
  }

  drawChart();
  if (isHome) {
    followArticleHash();
    window.addEventListener('hashchange', followArticleHash);
  }
})();
