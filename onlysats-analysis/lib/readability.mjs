// Measurable limits for the monthly reading and for the network section. Dates do not count as figures.
const MONTHS = 'gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre';
const DATE = new RegExp(`\\b(?:\\d{1,2}°? )?(?:${MONTHS})(?: \\d{4})?\\b|\\b20[1-3]\\d\\b(?![.,]\\d)`, 'gi');
const BANNED = ['snapshot', 'barra', 'barre', 'percentile', 'ATR', 'EMA', 'RSI', 'MACD', 'ADX', 'Fire sale', 'Bollinger', 'power law', 'close', 'drawdown', 'timeframe', 'hashrate', 'UTXO', 'fee'];

const SENTENCE_LIMITS = { figuresPerParagraph: 3, sameFigure: 2, wordsPerSentence: 25 };
const READING_LIMITS = { ...SENTENCE_LIMITS, words: 280, figures: 8 };
const NETWORK_LIMITS = { ...SENTENCE_LIMITS, words: 180, figures: 6 };
const READING_SECTIONS = 3;
const NETWORK_PARAGRAPHS = 3;

export const figures = text => String(text).replace(DATE, ' ').match(/\d+(?:[.,]\d+)*/g) ?? [];
const words = text => String(text).split(/\s+/).filter(Boolean);
const sentences = text => String(text).split(/(?<=[.!?:])\s+/).filter(Boolean);
const paragraphs = text => String(text).split(/\n{2,}/).filter(Boolean);

function textProblems(titles, blocks, limits) {
  const problems = [];
  const total = words(blocks.join(' ')).length;
  if (total > limits.words) problems.push(`${total} parole, massimo ${limits.words}`);

  const totalFigures = blocks.flatMap(figures).length;
  if (totalFigures > limits.figures) problems.push(`${totalFigures} numeri in tutto il testo, massimo ${limits.figures}`);

  const counts = new Map();
  for (const block of blocks) {
    const found = figures(block);
    if (found.length > limits.figuresPerParagraph) problems.push(`${found.length} numeri in un paragrafo: "${block.slice(0, 60)}…"`);
    for (const figure of found) counts.set(figure, (counts.get(figure) ?? 0) + 1);
    for (const sentence of sentences(block)) {
      const length = words(sentence).length;
      if (length > limits.wordsPerSentence) problems.push(`frase di ${length} parole: "${sentence.slice(0, 60)}…"`);
    }
  }
  for (const [figure, count] of counts) if (count > limits.sameFigure) problems.push(`${figure} ripetuto ${count} volte`);

  const all = [...titles, ...blocks].join('\n');
  if (/\d{4}-\d{2}-\d{2}|\bUTC\b/.test(all)) problems.push('data in formato tecnico');
  for (const term of BANNED) if (new RegExp(`\\b${term}\\b`, 'i').test(all)) problems.push(`termine tecnico: ${term}`);
  return problems;
}

export function readabilityProblems({ title, intro, sections }) {
  const blocks = [intro, ...sections.flatMap(section => paragraphs(section.body))];
  const problems = textProblems([title, ...sections.map(section => section.title)], blocks, READING_LIMITS);
  if (sections.length !== READING_SECTIONS) problems.push(`${sections.length} sezioni, previste ${READING_SECTIONS}`);
  return problems;
}

export function networkReadabilityProblems({ title, body }) {
  const blocks = paragraphs(body);
  const problems = textProblems([title], blocks, NETWORK_LIMITS);
  if (blocks.length > NETWORK_PARAGRAPHS) problems.push(`${blocks.length} paragrafi, massimo ${NETWORK_PARAGRAPHS}`);
  return problems;
}
