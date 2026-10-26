// Every number that reaches an article goes through a formatter that records it here.
// verifyTokens() then rejects any digit sequence in the final text that nobody registered,
// so a hard-coded or mistyped figure in a phrase variant stops the publication.
const integer = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const one = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const two = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const flexible = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });

export const tokens = text => String(text).match(/\d+(?:[.,]\d+)*/g) ?? [];

export function createFacts() {
  const used = new Set();
  const raw = text => { for (const token of tokens(text)) used.add(token); return text; };
  const wrap = format => value => raw(format(value));
  return {
    used,
    raw,
    int: wrap(value => integer.format(value)),
    n1: wrap(value => one.format(value)),
    n2: wrap(value => two.format(value)),
    flex: wrap(value => flexible.format(value)),
    pct: wrap(value => `${value >= 0 ? '+' : '−'}${one.format(Math.abs(value))}%`),
    abs: wrap(value => `${one.format(Math.abs(value))}%`),
    times: wrap(value => `${one.format(value)} volte`),
    date: wrap(value => String(value).slice(0, 10))
  };
}

export function verifyTokens(strings, used) {
  const unknown = new Set();
  for (const text of strings) {
    for (const token of tokens(text)) if (!used.has(token)) unknown.add(token);
  }
  return [...unknown];
}

export function* collectStrings(value) {
  if (typeof value === 'string') yield value;
  else if (Array.isArray(value)) for (const item of value) yield* collectStrings(item);
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) {
    if (key !== 'url') yield* collectStrings(item);
  }
}
