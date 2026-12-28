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

  const unit = current.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const candleDate = candle => new Date(candle[0] * 1000);

  // The chart takes its colours from the theme in style.css and reads them again when the theme changes.
  function readChartLook() {
    const styles = getComputedStyle(document.body);
    const token = name => styles.getPropertyValue(name).trim();
    const levels = [
      { value: current.support, name: 'Supporto', colour: token('--blue'), dash: '6 5' },
      { value: current.resistance, name: 'Resistenza', colour: token('--accent'), dash: '6 5' }
    ];
    if (template === 'dossier' && current.longTermAverage != null) {
      levels.push({ value: current.longTermAverage, name: 'Media', colour: token('--chart-average'), dash: '3 4' });
    }
    const bands = template === 'levels'
      ? [{ below: current.support, colour: token('--chart-support-band') }, { above: current.resistance, colour: token('--chart-resistance-band') }]
      : [];
    return {
      stroke: token('--chart-line'),
      palette: token('--chart-palette').split(',').map(colour => colour.trim()),
      core: Number(token('--chart-core')),
      levels,
      bands
    };
  }

  function drawPriceChart() {
    const chart = $('price-chart');
    if (!chart || !window.OnlySatsGraphLight) return;
    window.OnlySatsGraphLight(chart.parentElement, {
      readLook: readChartLook,
      labels: current.candles.map(candle => monthYear.format(candleDate(candle))),
      values: current.candles.map(candle => candle[1]),
      seriesName: 'Prezzo',
      dateHeading: 'Mese',
      halftone: 4,
      formatValue: value => `${number.format(value)} ${unit}`,
      formatTick: value => number.format(value),
      formatAxisDate: index => shortMonthYear.format(candleDate(current.candles[index]))
    });
  }

  drawPriceChart();
  if (isHome) {
    window.OnlySatsCometText?.($('article-intro'));
    followArticleHash();
    window.addEventListener('hashchange', followArticleHash);
  }
})();
