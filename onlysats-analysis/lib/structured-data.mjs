// Machine-readable views of the published analyses: meta description, JSON-LD and llms.txt.
// article.asOf is when the monthly candle OPENS, while article.price is its close, so the close belongs to the month's end.
export const SITE_URL = 'https://addr2-analyst.vercel.app';

const DESCRIPTION_LIMIT = 155;
const SITE_NAME = 'OnlySats Analysis';

const wholeNumber = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const monthAndYear = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const isoDay = date => date.toISOString().slice(0, 10);
const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);
const currencyOf = article => (article.pair?.endsWith('USDT') ? 'USDT' : 'USD');
const closingPrice = article => `${wholeNumber.format(article.price)} ${currencyOf(article)}`;
const absoluteUrl = (path, siteUrl) => new URL(path, `${siteUrl.replace(/\/+$/, '')}/`).href;

function parseUtc(value) {
  const date = new Date(String(value).replace(' UTC', 'Z').replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) throw new Error(`Data non valida: ${value}`);
  return date;
}

function analysedMonth(article) {
  if (article.lastBarClosed === false) throw new Error(`Candela mensile non chiusa per ${article.id}`);
  const firstDay = parseUtc(article.asOf);
  const lastDay = new Date(Date.UTC(firstDay.getUTCFullYear(), firstDay.getUTCMonth() + 1, 0));
  return { name: monthAndYear.format(firstDay), firstDay, lastDay };
}

function withArticulatedPreposition(formattedNumber) {
  const integerPart = formattedNumber.split(',')[0];
  if (integerPart === '0') return `dello ${formattedNumber}`;
  if (/^(1|11|8\d*)$/.test(integerPart)) return `dell'${formattedNumber}`;
  return `del ${formattedNumber}`;
}

function describeChange(changePct) {
  const size = oneDecimal.format(Math.abs(changePct));
  if (size === '0,0') return 'senza variazioni di rilievo nel mese';
  return `in ${changePct > 0 ? 'rialzo' : 'calo'} ${withArticulatedPreposition(size)}% nel mese`;
}

export function pageDescription(article) {
  const { name } = analysedMonth(article);
  const summary = `Bitcoin ha chiuso ${name} a ${closingPrice(article)}, ${describeChange(article.changePct)}.`;
  const complete = `${summary} L'analisi spiega il contesto e i livelli da osservare.`;
  return complete.length <= DESCRIPTION_LIMIT ? complete : summary;
}

function property(name, value, unitText, description) {
  return Number.isFinite(value) ? { '@type': 'PropertyValue', name, value, unitText, description } : null;
}

function sourceWorks(article) {
  return (article.sources ?? []).map(({ name, attribution, terms }) => ({
    '@type': 'CreativeWork',
    name,
    publisher: { '@type': 'Organization', name: attribution },
    usageInfo: terms
  }));
}

function monthlyDataset(article, pageUrl) {
  const { name, firstDay, lastDay } = analysedMonth(article);
  const currency = currencyOf(article);
  const closingDay = fullDate.format(lastDay);
  return {
    '@type': 'Dataset',
    '@id': `${pageUrl}#dati-mensili`,
    name: `Dati mensili di Bitcoin, ${name}`,
    description: `Chiusura, variazione e livelli di Bitcoin calcolati sulla candela mensile di ${name}, chiusa a fine giornata il ${closingDay} (UTC).`,
    inLanguage: 'it',
    isAccessibleForFree: true,
    temporalCoverage: `${isoDay(firstDay)}/${isoDay(lastDay)}`,
    isBasedOn: sourceWorks(article),
    variableMeasured: [
      property(`Chiusura di ${name}`, article.price, currency, `Ultimo prezzo del mese, a fine giornata il ${closingDay} (UTC).`),
      property(`Variazione di ${name}`, article.changePct, '%', `Variazione del prezzo nel mese di ${name}.`),
      property(`Supporto a fine ${name}`, article.support, currency, `Livello ricavato da reazioni passate del prezzo, riferito alla chiusura del ${closingDay}.`),
      property(`Resistenza a fine ${name}`, article.resistance, currency, `Livello ricavato da reazioni passate del prezzo, riferito alla chiusura del ${closingDay}.`)
    ].filter(Boolean)
  };
}

function longTermDataset(article, pageUrl) {
  if (!article.cycle?.asOf) return null;
  const measuredOn = parseUtc(article.cycle.asOf);
  const day = fullDate.format(measuredOn);
  const variableMeasured = [
    property('Media a 200 settimane', article.cycle.wma200, currencyOf(article), `Valore del ${day}.`),
    property('Rapporto tra prezzo e media a 200 settimane', article.cycle.priceTo200wMA, 'rapporto', `Calcolato con il prezzo del ${day}, che può differire dalla chiusura del mese analizzato.`)
  ].filter(Boolean);
  if (!variableMeasured.length) return null;
  return {
    '@type': 'Dataset',
    '@id': `${pageUrl}#dati-lungo-periodo`,
    name: `Bitcoin e la media di lungo periodo, ${day}`,
    description: `Media a 200 settimane di Bitcoin e rapporto tra prezzo e media, misurati il ${day} (UTC).`,
    inLanguage: 'it',
    isAccessibleForFree: true,
    temporalCoverage: isoDay(measuredOn),
    isBasedOn: sourceWorks(article),
    variableMeasured
  };
}

function readings(article) {
  const beginner = { '@type': 'WebPageElement', name: 'Lettura Principiante', isAccessibleForFree: true };
  const pro = { '@type': 'WebPageElement', name: 'Lettura Pro', isAccessibleForFree: false };
  return article.proSealed ? [beginner, pro] : [beginner];
}

function serializeForScript(value) {
  return JSON.stringify(value).replace(/[<\u{2028}\u{2029}]/gu, character =>
    `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

export function renderJsonLd(article, siteUrl) {
  const pageUrl = absoluteUrl(article.page, siteUrl);
  const site = { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('', siteUrl) };
  return serializeForScript({
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${pageUrl}#analisi`,
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    headline: article.title,
    description: pageDescription(article),
    inLanguage: 'it',
    dateCreated: parseUtc(article.generatedAt).toISOString(),
    author: site,
    publisher: site,
    about: { '@type': 'Thing', name: 'Bitcoin', sameAs: 'https://it.wikipedia.org/wiki/Bitcoin' },
    isAccessibleForFree: true,
    hasPart: readings(article),
    isBasedOn: [monthlyDataset(article, pageUrl), longTermDataset(article, pageUrl)].filter(Boolean)
  });
}

function sourcesSentence(articles) {
  const names = [...new Set(articles.flatMap(article => (article.sources ?? []).map(source => source.attribution)))];
  return names.length ? ` I prezzi vengono da ${new Intl.ListFormat('it-IT').format(names)}.` : '';
}

function analysisLine(article, siteUrl) {
  const { name } = analysedMonth(article);
  return `- [${capitalize(name)}](${absoluteUrl(article.page, siteUrl)}): chiusura a ${closingPrice(article)}, ${describeChange(article.changePct)}`;
}

export function renderLlmsTxt(articles, siteUrl) {
  const newestFirst = [...articles].sort((a, b) => parseUtc(b.asOf) - parseUtc(a.asOf));
  return `# ${SITE_NAME}

> Blog in italiano che ogni mese racconta l'andamento di Bitcoin sul lungo periodo.

Ogni analisi riguarda un solo mese ed esce dopo la chiusura della sua candela mensile. La chiusura è l'ultimo prezzo di quel mese (ora UTC), quindi può essere lontana dal prezzo di oggi.${sourcesSentence(articles)}

Supporto e resistenza sono livelli ricavati da reazioni passate del prezzo e possono non reggere in futuro. Il sito non fa previsioni e non dà consigli di investimento.

La lettura Principiante è gratuita e si trova nel testo della pagina. La lettura Pro, più tecnica, è cifrata e si sblocca con un pagamento Lightning.

## Analisi mensili

${newestFirst.map(article => analysisLine(article, siteUrl)).join('\n')}

## Sito

- [Pagina iniziale](${absoluteUrl('', siteUrl)}): l'analisi più recente e l'archivio
`;
}
