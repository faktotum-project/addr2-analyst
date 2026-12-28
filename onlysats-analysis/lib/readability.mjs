// Measurable limits for the Beginner reading. Dates do not count as figures.
const MONTHS = 'gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre';
const DATE = new RegExp(`\\b(?:\\d{1,2}°? )?(?:${MONTHS})(?: \\d{4})?\\b|\\b20[1-3]\\d\\b(?![.,]\\d)`, 'gi');
const BANNED = ['snapshot', 'barra', 'barre', 'percentile', 'ATR', 'EMA', 'RSI', 'MACD', 'ADX', 'Fire sale', 'Bollinger', 'power law', 'close', 'drawdown', 'timeframe'];

export const LIMITS = { words: 280, figures: 8, figuresPerParagraph: 3, sameFigure: 2, wordsPerSentence: 25, sections: 3 };

export const figures = text => String(text).replace(DATE, ' ').match(/\d+(?:[.,]\d+)*/g) ?? [];
const words = text => String(text).split(/\s+/).filter(Boolean);
const sentences = text => String(text).split(/(?<=[.!?:])\s+/).filter(Boolean);
export const paragraphs = text => String(text).split(/\n{2,}/).filter(Boolean);

export function readabilityProblems({ title, intro, sections }) {
  const problems = [];
  const blocks = [intro, ...sections.flatMap(section => paragraphs(section.body))];
  const total = words(blocks.join(' ')).length;
  if (total > LIMITS.words) problems.push(`${total} parole, massimo ${LIMITS.words}`);
  if (sections.length !== LIMITS.sections) problems.push(`${sections.length} sezioni, previste ${LIMITS.sections}`);

  const totalFigures = blocks.flatMap(figures).length;
  if (totalFigures > LIMITS.figures) problems.push(`${totalFigures} numeri in tutta la lettura, massimo ${LIMITS.figures}`);

  const counts = new Map();
  for (const block of blocks) {
    const found = figures(block);
    if (found.length > LIMITS.figuresPerParagraph) problems.push(`${found.length} numeri in un paragrafo: "${block.slice(0, 60)}…"`);
    for (const figure of found) counts.set(figure, (counts.get(figure) ?? 0) + 1);
    for (const sentence of sentences(block)) {
      const length = words(sentence).length;
      if (length > LIMITS.wordsPerSentence) problems.push(`frase di ${length} parole: "${sentence.slice(0, 60)}…"`);
    }
  }
  for (const [figure, count] of counts) if (count > LIMITS.sameFigure) problems.push(`${figure} ripetuto ${count} volte`);

  const all = [title, ...sections.map(section => section.title), ...blocks].join('\n');
  if (/\d{4}-\d{2}-\d{2}|\bUTC\b/.test(all)) problems.push('data in formato tecnico');
  for (const term of BANNED) if (new RegExp(`\\b${term}\\b`, 'i').test(all)) problems.push(`termine tecnico: ${term}`);
  return problems;
}
