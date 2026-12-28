(() => {
  const articles = window.ONLYSATS_ARTICLES || [];
  if (!articles.length) return;

  const $ = id => document.getElementById(id);
  const number = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const dateTime = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const shortDate = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short', timeZone: 'UTC' });

  const base = document.body.dataset.base || '.';
  const pageArticleId = document.body.dataset.articleId || null;
  const isHome = document.body.dataset.page === 'home' || !pageArticleId;
  const pageHref = article => (base === '.' ? (article.page || `analisi/${article.id}.html`) : `${article.id}.html`);
  const assetHref = rel => (base === '.' ? rel : `${base}/${rel}`);

  const marketTime = article => Date.parse(article.asOf.replace(' UTC', 'Z').replace(' ', 'T'));
  const sorted = [...articles].sort((a, b) => marketTime(b) - marketTime(a));
  const featured = sorted[0];

  // Backward compatibility: old links like index.html#<id> redirect directly to analisi/<id>.html.
  if (isHome && location.hash.length > 1) {
    const hashId = decodeURIComponent(location.hash.slice(1));
    const target = articles.find(article => article.id === hashId);
    if (target) {
      location.replace(pageHref(target));
      return;
    }
  }

  const current = pageArticleId
    ? (articles.find(article => article.id === pageArticleId) || featured)
    : featured;
  const template = document.body.dataset.template || current.template || 'editorial';

  const chartCanvas = $('price-chart');
  const chartWrap = chartCanvas?.parentElement || null;
  const tooltip = $('chart-tooltip');
  const modeButtons = [...document.querySelectorAll('.mode-button')];
  let hoverIndex = -1;
  let mode = 'beginner';
  try { mode = localStorage.getItem('onlysats-reading-mode') === 'pro' ? 'pro' : 'beginner'; } catch {}

  const store = {
    get: key => { try { return localStorage.getItem(key); } catch { return null; } },
    set: (key, value) => { try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch {} }
  };

  // Pro access: sealed in data.js (AES-GCM, one key per article); /api/pro/keys exchanges the
  // Lightning access token for per-article keys.
  const pro = {
    token: store.get('onlysats-pro-token'),
    pending: (() => { try { return JSON.parse(store.get('onlysats-pro-pending')); } catch { return null; } })(),
    opened: new Map(),
    offer: null,
    invoice: null,
    message: '',
    busy: false,
    polling: false
  };

  const text = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  const node = (tag, className, value) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  };
  const price = value => value == null ? '—' : number.format(value);
  const unit = article => article.pair.endsWith('USDT') ? 'USDT' : 'USD';
  const fullPrice = (article, value) => value == null ? 'non disponibile' : `${price(value)} ${unit(article)}`;
  const tfLabel = timeframe => timeframe === '1mo' ? '1M' : timeframe.toUpperCase();

  const tokenExp = token => {
    try { return JSON.parse(atob(token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).exp || 0; } catch { return 0; }
  };
  const proActive = () => Boolean(pro.token) && tokenExp(pro.token) > Date.now() / 1000;
  const bytes = base64 => Uint8Array.from(atob(base64), char => char.charCodeAt(0));

  async function openEnvelope(key, id, field, envelope) {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes(envelope.iv), additionalData: new TextEncoder().encode(`${id}:${field}`) },
      key, bytes(envelope.ct)
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }

  async function api(path, init) {
    const response = await fetch(path, { cache: 'no-store', ...init });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(body.error || `Errore ${response.status}`), { status: response.status });
    return body;
  }

  async function unlockAll() {
    const sealed = articles.filter(article => article.proSealed && !pro.opened.has(article.id));
    if (!proActive() || !sealed.length || !window.crypto?.subtle) return;
    try {
      const { keys } = await api('/api/pro/keys', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${pro.token}` },
        body: JSON.stringify({ ids: sealed.map(article => article.id) })
      });
      for (const article of sealed) {
        const key = await crypto.subtle.importKey('raw', bytes(keys[article.id]), 'AES-GCM', false, ['decrypt']);
        pro.opened.set(article.id, {
          pro: await openEnvelope(key, article.id, 'pro', article.proSealed),
          onchain: article.onchainSealed ? await openEnvelope(key, article.id, 'onchain', article.onchainSealed) : null
        });
      }
      pro.message = '';
    } catch (error) {
      if (error.status === 401) setToken(null);
      pro.message = error.status === 401 ? 'Il codice di accesso non è valido o è scaduto.' : 'Non è stato possibile aprire la lettura Pro. Riprova tra poco.';
    }
  }

  function setToken(token) {
    pro.token = token;
    store.set('onlysats-pro-token', token);
    if (!token) pro.opened.clear();
  }

  function proContent(article) {
    const opened = pro.opened.get(article.id);
    if (!opened) return null;
    if (!opened.onchain) return opened.pro;
    const sections = [...opened.pro.sections];
    sections.splice(Math.max(0, sections.length - 1), 0, opened.onchain.section);
    return { ...opened.pro, sections };
  }

  function setPending(pending) {
    pro.pending = pending;
    store.set('onlysats-pro-pending', pending && JSON.stringify(pending));
    if (!pending) pro.invoice = null;
  }

  async function pollInvoice() {
    if (pro.polling || !pro.pending) return;
    pro.polling = true;
    while (pro.pending) {
      if (Date.now() > pro.pending.until) {
        setPending(null);
        pro.message = 'La fattura è scaduta senza pagamento. Puoi generarne una nuova.';
        break;
      }
      try {
        const status = await api(`/api/pro/status?hash=${encodeURIComponent(pro.pending.hash)}`);
        if (status.token) {
          setToken(status.token);
          setPending(null);
          await unlockAll();
          break;
        }
        if (status.expired) { setPending(null); pro.message = 'Questo pagamento ha già esaurito il periodo di accesso.'; break; }
      } catch (error) {
        if (error.status === 400 || error.status === 403) { setPending(null); pro.message = error.message; break; }
      }
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
    pro.polling = false;
    refreshArticle();
  }

  async function buy() {
    pro.busy = true; pro.message = ''; refreshArticle();
    try {
      const invoice = await api('/api/pro/invoice', { method: 'POST' });
      setPending({ hash: invoice.paymentHash, until: Date.now() + (invoice.expiresInSec + 60) * 1000 });
      pro.invoice = invoice;
      pollInvoice();
    } catch (error) {
      pro.message = error.message;
    }
    pro.busy = false;
    refreshArticle();
  }

  async function useCode(code) {
    const token = code.trim();
    if (!token) return;
    setToken(token);
    if (!proActive()) {
      setToken(null);
      pro.message = 'Il codice di accesso non è valido o è scaduto.';
    } else {
      await unlockAll();
    }
    refreshArticle();
  }

  function renderPaywall(host) {
    const box = node('div', 'paywall');
    box.append(node('span', 'paywall-kicker', 'ONLYSATS PRO'), node('h3', '', 'Lettura Pro con i dati on-chain del nostro full node'));
    box.append(node('p', '', 'Indicatori, livelli e scenari condizionali, più una sezione on-chain calcolata sui blocchi del periodo dal nostro nodo Bitcoin: hashrate, difficoltà, commissioni, uso dei blocchi ed emissione. Un pagamento Lightning sblocca tutte le analisi, anche quelle in archivio.'));
    if (pro.offer) {
      box.append(node('p', 'paywall-price', `${number.format(pro.offer.priceSats)} sats · ${pro.offer.days} giorni di accesso`));
    } else if (pro.offer === false) {
      box.append(node('p', 'paywall-note', location.protocol === 'file:' ? 'Il pagamento è disponibile solo sul sito pubblicato.' : 'I pagamenti non sono disponibili in questo momento.'));
    }
    if (pro.invoice) {
      const invoice = node('div', 'paywall-invoice');
      if (typeof window.qrcode === 'function') {
        const qr = window.qrcode(0, 'L');
        qr.addData(pro.invoice.paymentRequest.toUpperCase(), 'Alphanumeric');
        qr.make();
        const image = node('img', 'paywall-qr');
        image.src = qr.createDataURL(5, 4);
        image.alt = 'Codice QR della fattura Lightning';
        invoice.append(image);
      }
      const actions = node('div', 'paywall-actions');
      const wallet = node('a', 'paywall-button', 'Apri nel wallet');
      wallet.href = `lightning:${pro.invoice.paymentRequest}`;
      const copy = node('button', 'paywall-secondary', 'Copia fattura');
      copy.type = 'button';
      copy.addEventListener('click', () => navigator.clipboard?.writeText(pro.invoice.paymentRequest).then(() => { copy.textContent = 'Copiata'; }));
      actions.append(wallet, copy);
      invoice.append(actions, node('p', 'paywall-note', 'In attesa del pagamento… la pagina si sblocca da sola appena la fattura risulta pagata.'));
      box.append(invoice);
    } else if (pro.pending) {
      box.append(node('p', 'paywall-note', 'Verifica del pagamento in corso…'));
    } else if (pro.offer) {
      const button = node('button', 'paywall-button', pro.busy ? 'Creo la fattura…' : 'Sblocca con Lightning ⚡');
      button.type = 'button';
      button.disabled = pro.busy;
      button.addEventListener('click', buy);
      box.append(button);
    }
    if (pro.message) box.append(node('p', 'paywall-error', pro.message));
    const restore = node('details', 'paywall-restore');
    const form = node('form');
    const input = node('input');
    input.type = 'text';
    input.placeholder = 'Incolla il codice di accesso';
    input.setAttribute('aria-label', 'Codice di accesso Pro');
    input.autocomplete = 'off';
    const submit = node('button', 'paywall-secondary', 'Usa il codice');
    submit.type = 'submit';
    form.append(input, submit);
    form.addEventListener('submit', event => { event.preventDefault(); useCode(input.value); });
    restore.append(node('summary', '', 'Hai già un codice di accesso?'), form);
    box.append(restore);
    host.append(box);
    if (pro.offer === null) {
      pro.offer = undefined;
      api('/api/pro/invoice').then(offer => { pro.offer = offer; }, () => { pro.offer = false; }).then(refreshArticle);
    }
  }

  function renderProStatus() {
    const host = $('pro-status');
    if (!host) return;
    host.replaceChildren();
    if (!proActive()) return;
    host.append(node('span', '', `Pro attivo fino al ${dateTime.format(new Date(tokenExp(pro.token) * 1000))}. `));
    const copy = node('button', 'link-button', 'Copia il codice di accesso');
    copy.type = 'button';
    copy.title = 'Serve per usare Pro su un altro dispositivo';
    copy.addEventListener('click', () => navigator.clipboard?.writeText(pro.token).then(() => { copy.textContent = 'Codice copiato'; }));
    host.append(copy);
  }

  function renderNewsBlock(host, newsBlock) {
    if (!host) return;
    host.replaceChildren();
    if (!newsBlock?.items?.length) return;
    const valid = newsBlock.items.filter(item => /^https:\/\//.test(item.url));
    if (!valid.length) return;
    const view = newsBlock.view === 'timeline' ? 'timeline' : 'cards';
    const section = node('section', `news-section news-section--${view}`);
    section.setAttribute('aria-labelledby', 'news-title');

    const head = node('div', 'section-heading');
    const left = node('div');
    left.append(
      node('span', 'section-index', `03 / ${current.uiCopy?.newsKicker || 'RASSEGNA'}`),
      Object.assign(node('h2', '', newsBlock.title || current.uiCopy?.newsTitle || 'Notizie del periodo'), { id: 'news-title' })
    );
    head.append(left, node('span', 'news-view-tag', view === 'timeline' ? 'TIMELINE MENSILE' : 'PER CATEGORIA'));
    section.append(head);
    if (newsBlock.intro) section.append(node('p', 'news-intro', newsBlock.intro));

    if (view === 'timeline') {
      const list = node('ol', 'news-timeline');
      for (const item of valid) {
        const key = item.categoryKey || 'contesto';
        const li = node('li', 'timeline-item');
        li.dataset.category = key;
        const stamp = node('div', 'timeline-stamp');
        const time = node('time', '', shortDate.format(new Date(`${item.date}T00:00:00Z`)));
        time.dateTime = item.date;
        stamp.append(time);
        if (item.window) stamp.append(node('span', 'timeline-window', `digest ${item.window}`));
        const card = node('div', 'timeline-card');
        card.append(node('span', `news-badge news-badge--${key}`, item.category || 'Contesto'));
        const h4 = node('h4');
        const link = node('a', '', item.title);
        link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
        h4.append(link);
        card.append(h4);
        const summary = item.summary || item.text;
        if (summary) card.append(node('p', 'news-summary', summary));
        const src = node('a', 'news-source-link', `Fonte: ${item.source} `);
        src.href = item.url; src.target = '_blank'; src.rel = 'noopener noreferrer';
        src.append(node('span', '', '↗'));
        card.append(src);
        li.append(stamp, card);
        list.append(li);
      }
      section.append(list);
    } else {
      const board = node('div', 'news-board');
      for (const item of valid) {
        const key = item.categoryKey || 'contesto';
        const card = node('article', 'news-card');
        card.dataset.category = key;
        const top = node('div', 'news-card-top');
        top.append(node('span', `news-badge news-badge--${key}`, item.category || 'Contesto'));
        const time = node('time', 'news-date', shortDate.format(new Date(`${item.date}T00:00:00Z`)));
        time.dateTime = item.date;
        top.append(time);
        card.append(top);
        const h4 = node('h4');
        const link = node('a', '', item.title);
        link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
        h4.append(link);
        card.append(h4);
        const summary = item.summary || item.text;
        if (summary) card.append(node('p', 'news-summary', summary));
        const foot = node('div', 'news-card-foot');
        const src = node('a', 'news-source-link', `${item.source} `);
        src.href = item.url; src.target = '_blank'; src.rel = 'noopener noreferrer';
        src.append(node('span', '', '↗'));
        foot.append(src);
        card.append(foot);
        board.append(card);
      }
      section.append(board);
    }
    host.append(section);
  }

  function renderCopy() {
    text('mode-description', mode === 'pro'
      ? 'Indicatori, struttura di mercato, scenari condizionali e dati on-chain.'
      : 'Parole semplici, termini spiegati e contesto per iniziare.');
    modeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
    renderProStatus();
    const sections = $('article-sections');
    if (!sections) return;
    sections.replaceChildren();
    const glossaryHost = $('glossary');
    if (glossaryHost) glossaryHost.replaceChildren();
    const newsHost = $('news-host');
    const content = mode === 'pro' ? proContent(current) : current.beginner;
    if (!content) {
      text('article-intro', 'La lettura Pro di questa analisi è riservata agli abbonati OnlySats Pro.');
      renderPaywall(sections);
      if (newsHost) renderNewsBlock(newsHost, current.beginner.newsBlock);
      return;
    }
    text('article-intro', content.intro);
    const numbered = template === 'briefing';
    content.sections.forEach((item, idx) => {
      const section = node('section', 'analysis-section');
      if (numbered) section.append(node('span', 'card-num', String(idx + 1).padStart(2, '0')));
      section.append(node('h3', '', item.title), node('p', '', item.body));
      if (item.news?.length) {
        const list = node('ul', 'news-list');
        for (const entry of item.news) {
          if (!/^https:\/\//.test(entry.url)) continue;
          const row = node('li');
          const link = node('a', '', entry.title);
          link.href = entry.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
          row.append(link);
          const bodyText = entry.summary || entry.text;
          if (bodyText) row.append(node('span', 'news-text', bodyText));
          row.append(node('span', 'news-meta', `${entry.source} · ${shortDate.format(new Date(`${entry.date}T00:00:00Z`))}`));
          list.append(row);
        }
        section.append(list);
      }
      sections.append(section);
    });
    if (newsHost) renderNewsBlock(newsHost, content.newsBlock || current.beginner.newsBlock);
    if (glossaryHost && content.glossary?.length) {
      const box = node('div', 'glossary');
      const definitions = node('dl');
      for (const item of content.glossary) {
        definitions.append(node('dt', '', item.term), node('dd', '', item.meaning));
      }
      box.append(node('h3', '', current.uiCopy?.glossaryTitle || 'Parole da conoscere'), definitions);
      glossaryHost.append(box);
    }
  }

  function renderOnchainAside() {
    const onchainHost = $('onchain-panel');
    if (!onchainHost) return;
    const onchain = mode === 'pro' ? pro.opened.get(current.id)?.onchain : null;
    onchainHost.hidden = !onchain;
    if (onchain) {
      const rows = $('onchain-list');
      rows.replaceChildren();
      for (const [label, value] of onchain.metrics) {
        const row = node('div');
        row.append(node('dt', '', label), node('dd', '', value));
        rows.append(row);
      }
      text('onchain-source', `${onchain.source}, blocchi ${number.format(onchain.blocks.first)}–${number.format(onchain.blocks.last)}.`);
    }
  }

  function refreshArticle() {
    if (isHome) return;
    renderCopy();
    renderOnchainAside();
  }

  function renderHome() {
    const tfHost = $('timeframe-options');
    if (tfHost && featured) {
      tfHost.replaceChildren();
      const a = node('a', 'tf-link', '1M · ULTIMA');
      a.href = pageHref(featured);
      a.setAttribute('aria-current', 'page');
      a.setAttribute('aria-label', 'Apri l\'analisi mensile più recente');
      tfHost.append(a);
    }
    text('article-label', featured.label);
    text('article-date', dateTime.format(new Date(featured.generatedAt)));
    text('article-title', featured.title);
    text('article-intro', featured.beginner.intro);
    const stamp = featured.asOf.replace(' UTC', '').replace(' ', ' · ');
    text('snapshot-note', `Dati al ${stamp} UTC · ${featured.lastBarClosed ? 'barra chiusa' : 'barra in corso'} · layout ${featured.uiCopy?.templateLabel || featured.template}`);
    text('metric-price', price(featured.price));
    text('metric-pair', featured.pair);
    const change = $('metric-change');
    if (change) {
      change.textContent = `${featured.changePct >= 0 ? '+' : ''}${decimal.format(featured.changePct)}%`;
      change.className = featured.changePct >= 0 ? 'positive' : 'negative';
    }
    text('metric-timeframe', `su 1 barra ${featured.timeframe}`);
    text('metric-support', price(featured.support));
    text('metric-resistance', price(featured.resistance));
    text('chart-pair', `${featured.pair} / ${tfLabel(featured.timeframe)}`);
    text('chart-period', `${featured.candles.length} BARRE`);
    const openLink = $('open-featured-link');
    if (openLink) openLink.href = pageHref(featured);
    const fullChart = $('full-chart-link');
    if (fullChart) fullChart.href = assetHref(featured.chart);

    const grid = $('archive-grid');
    if (grid) {
      grid.replaceChildren();
      text('archive-count', `${sorted.length} ANALISI`);
      for (const article of sorted) {
        const card = node('a', 'archive-card');
        card.href = pageHref(article);
        card.dataset.template = article.template || 'editorial';
        const date = dateTime.format(new Date(article.generatedAt));
        const label = node('small', '', `${tfLabel(article.timeframe)} · ${date}`);
        const title = node('strong', '', article.title);
        const meta = node('span', 'archive-card-meta', `${article.uiCopy?.templateLabel || article.label} `);
        meta.append(node('span', 'arrow', '↗'));
        card.append(label, title, meta);
        grid.append(card);
      }
    }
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
    const wma = template === 'dossier' ? current.cycle?.wma200 : null;
    const extra = wma != null ? [wma] : [];
    const low = Math.min(...prices, current.support, current.resistance, ...extra);
    const high = Math.max(...prices, current.support, current.resistance, ...extra);
    const padding = Math.max(1, (high - low) * .09);
    const yMin = low - padding;
    const yMax = high + padding;
    const left = width < 520 ? 8 : 20;
    const right = width < 520 ? 55 : 76;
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

    ctx.font = width < 520 ? '10px system-ui' : '11px system-ui';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = styles.grid;
    ctx.fillStyle = '#8797a2';
    ctx.lineWidth = 1;
    for (let step = 0; step <= 4; step++) {
      const yy = top + step * plotHeight / 4;
      ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(width - right, yy); ctx.stroke();
      ctx.fillText(price(yMax - step * (yMax - yMin) / 4), width - right + 8, yy);
    }
    for (let step = 0; step <= 3; step++) {
      const xx = left + step * plotWidth / 3;
      ctx.beginPath(); ctx.moveTo(xx, top); ctx.lineTo(xx, height - bottom); ctx.stroke();
      const index = Math.round(step * (rows.length - 1) / 3);
      const label = shortDate.format(new Date(rows[index][0] * 1000));
      ctx.fillText(label, Math.min(xx, width - right - 32), height - 12);
    }

    // Briefing template draws subtle bar-to-bar return ticks along the baseline.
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

    const levels = [
      { value: current.support, name: 'S', color: '#6e9ec3' },
      { value: current.resistance, name: 'R', color: '#f1a15a' }
    ];
    if (wma != null) levels.push({ value: wma, name: '200W', color: '#9fb4c7' });
    for (const level of levels) {
      const yy = y(level.value);
      ctx.save();
      ctx.setLineDash(level.name === '200W' ? [3, 4] : [6, 5]);
      ctx.strokeStyle = level.color;
      ctx.globalAlpha = .88;
      ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(width - right, yy); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = level.color;
      ctx.fillText(level.name, width - right + 8, Math.max(top + 8, Math.min(height - bottom - 8, yy - 12)));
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
        node('span', '', new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(row[0] * 1000)) + ' UTC')
      );
      tooltip.hidden = false;
      drawChart();
    });
    chartCanvas.addEventListener('pointerleave', () => { hoverIndex = -1; tooltip.hidden = true; drawChart(); });
  }

  modeButtons.forEach(button => button.addEventListener('click', () => {
    mode = button.dataset.mode;
    try { localStorage.setItem('onlysats-reading-mode', mode); } catch {}
    refreshArticle();
  }));

  if (chartWrap) {
    if ('ResizeObserver' in window) new ResizeObserver(drawChart).observe(chartWrap);
    else window.addEventListener('resize', drawChart);
  }

  if (isHome) {
    renderHome();
    drawChart();
  } else {
    refreshArticle();
    drawChart();
    unlockAll().then(() => { if (pro.opened.size || pro.message) refreshArticle(); });
    pollInvoice();
  }
})();
