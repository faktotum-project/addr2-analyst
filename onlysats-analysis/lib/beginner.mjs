// Beginner reading: three fixed sections in plain Italian, chosen from the data and measured by lib/readability.mjs.
// s.price.last is the month close; s.cycle.price is a daily price at s.cycle.asOf, possibly of a day still open.
// Comparisons use the month close. The daily price appears only when it changes the picture, next to its own date.
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const SECTION_TITLES = ['Cosa è successo', 'Dove siamo nel lungo periodo', 'Cosa osservare'];
// A zone is made of past highs, past lows or both, and each case needs a definition that is true for it.
export const DEFINITIONS = {
  support: {
    lows: 'Un supporto è una zona in cui in passato gli acquisti hanno frenato la discesa.',
    highs: 'Qui il supporto è un vecchio ostacolo: una zona che aveva frenato la salita e che, una volta superata, può fare da sostegno.',
    mixed: 'Un supporto è una zona che può frenare la discesa: qui in passato il prezzo ha cambiato direzione sia scendendo sia salendo.',
    unknown: 'Un supporto è una zona che può frenare la discesa, perché in passato il prezzo ci ha già cambiato direzione.'
  },
  resistance: {
    highs: 'Una resistenza è una zona in cui in passato le vendite hanno frenato la salita.',
    lows: 'Qui la resistenza è un vecchio sostegno: una zona che aveva frenato la discesa e che, una volta persa, può fare da ostacolo.',
    mixed: 'Una resistenza è una zona che può frenare la salita: qui in passato il prezzo ha cambiato direzione sia salendo sia scendendo.',
    unknown: 'Una resistenza è una zona che può frenare la salita, perché in passato il prezzo ci ha già cambiato direzione.'
  }
};

const FLAT_PCT = 2;
const DATED_PRICE_GAP_PCT = 3;
const SAME_PRICE_PCT = 0.05;
const NEAR_RECORD_PCT = 8;
const FAR_FROM_RECORD_PCT = 35;
const ON_AVERAGE_PCT = 2;
const USEFUL_LEVEL_PCT = 40;
const MONTH_EXTREME_PCT = 5;
const WICK_PCT = 3;
const AVERAGE_DATE_TOLERANCE_DAYS = 3;
const DAY_MS = 86400000;
const AVERAGE = 'la sua media degli ultimi quattro anni circa';

const glossary = {
  'Chiusura': 'L\'ultimo prezzo del periodo. Quella mensile è il prezzo alla fine dell\'ultimo giorno del mese.',
  'USDT': 'Una moneta digitale che segue il valore del dollaro.',
  'Media degli ultimi quattro anni': 'Il prezzo medio di circa quattro anni. Serve a guardare oltre il singolo mese.',
  'Supporto': 'Zona di prezzo sotto o attorno alla chiusura che può frenare una discesa. Può cedere.',
  'Resistenza': 'Zona di prezzo sopra o attorno alla chiusura che può frenare una salita. Può essere superata.',
  'Halving': 'Il dimezzamento dei nuovi bitcoin creati con ogni blocco. Avviene circa ogni quattro anni.',
  'Riserva di valore': 'Un bene usato per conservare ricchezza nel tempo. Il prezzo di Bitcoin può comunque oscillare molto.'
};

const capitalize = text => text[0].toUpperCase() + text.slice(1);
const joinSentences = sentences => sentences.filter(Boolean).join(' ');
const joinParagraphs = blocks => blocks.filter(Boolean).join('\n\n');
const percentFrom = (value, reference) => (value / reference - 1) * 100;
const inMonth = name => (/^a/.test(name) ? 'ad ' : 'a ') + name;

function ofPercent(percent) {
  if (/^0/.test(percent)) return `dello ${percent}`;
  return /^(?:8|1(?!\d)|11(?!\d))/.test(percent) ? `dell'${percent}` : `del ${percent}`;
}

export function monthNames(asOfSeconds) {
  const date = new Date(asOfSeconds * 1000);
  const index = date.getUTCMonth();
  return { name: MONTHS[index], previous: MONTHS[(index + 11) % 12], year: date.getUTCFullYear() };
}

function onDay(isoDate) {
  const [year, month, day] = String(isoDate).slice(0, 10).split('-').map(Number);
  const article = day === 8 || day === 11 ? 'l\'' : 'il ';
  return `${article}${day === 1 ? '1°' : day} ${MONTHS[month - 1]} ${year}`;
}

// Reports written before the zones had edges only carry the average price of each level.
export function zoneOf({ price, low = price, high = price, highs, lows }) {
  const origin = highs === undefined || lows === undefined ? 'unknown'
    : highs === 0 ? 'lows' : lows === 0 ? 'highs' : 'mixed';
  return { price, low, high, origin };
}
export const isInside = (price, zone) => price >= zone.low && price <= zone.high;
const overlaps = (left, right) => left.low <= right.high && right.low <= left.high;
function sideReached(price, { support, resistance }) {
  if (price < support.low) return 'support';
  return price > resistance.high ? 'resistance' : null;
}

function daysAfterMonth(asOfSeconds, isoDate) {
  const start = new Date(asOfSeconds * 1000);
  const nextMonth = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1);
  return (Date.parse(String(isoDate).slice(0, 10)) - nextMonth) / DAY_MS;
}

function roundPrice(value) {
  const step = value >= 10000 ? 100 : 10;
  return Math.round(value / step) * step;
}

function directionOf(changePct) {
  if (Math.abs(changePct) < FLAT_PCT) return 'flat';
  return changePct > 0 ? 'up' : 'down';
}

function fractionOf(size) {
  if (size >= 22.5 && size <= 27.5) return 'circa un quarto';
  if (size >= 18.5 && size <= 21.5) return 'circa un quinto';
  return size >= 9 && size <= 11 ? 'circa un decimo' : null;
}

const MOVE_WORDS = {
  up: { noun: 'rialzo', present: 'sale', past: 'è salito', gains: 'guadagna', compared: 'più', side: 'sopra' },
  down: { noun: 'calo', present: 'scende', past: 'è sceso', gains: 'perde', compared: 'meno', side: 'sotto' }
};

function recordDistance(gapPct) {
  if (gapPct > 75) return 'vale meno di un quarto del';
  if (gapPct > 66.7) return 'vale meno di un terzo del';
  if (gapPct > 50) return 'vale meno della metà del';
  if (gapPct > 46) return 'vale poco più della metà del';
  if (gapPct > 35) return 'è più di un terzo sotto il';
  if (gapPct > 31.5) return 'è circa un terzo sotto il';
  if (gapPct > 27) return 'è più di un quarto sotto il';
  if (gapPct > 23) return 'è circa un quarto sotto il';
  if (gapPct > 18) return 'è circa un quinto sotto il';
  return gapPct > 12 ? 'è più di un decimo sotto il' : 'è circa un decimo sotto il';
}

// The highest daily close can be the running price of the day the report was made, which is not yet a record.
function describeRecord({ s, ath }) {
  const gapPct = -percentFrom(s.price.last, ath);
  const isRunningPrice = Boolean(s.cycle) && Math.abs(percentFrom(s.cycle.price, ath)) <= SAME_PRICE_PCT;
  if (isRunningPrice) return gapPct < NEAR_RECORD_PCT ? 'è vicino ai suoi prezzi più alti' : null;
  if (gapPct < SAME_PRICE_PCT) return 'è al suo prezzo di chiusura più alto';
  const name = s.cycle ? 'suo record' : 'suo massimo';
  return gapPct < NEAR_RECORD_PCT ? `è vicino al ${name}` : `${recordDistance(gapPct)} ${name}`;
}

function readPosition(ctx) {
  const { s, ath, zones, supDist, resDist, previous } = ctx;
  const { cycle, price } = s;
  const recent = cycle?.price ?? null;
  const isUseful = { support: supDist <= USEFUL_LEVEL_PCT, resistance: resDist <= USEFUL_LEVEL_PCT };
  const recentSide = recent === null ? null : sideReached(recent, zones);
  const recentCrossed = isUseful[recentSide] ? recentSide : null;
  const recentGapPct = recent === null ? 0 : percentFrom(recent, price.last);
  const previousZones = previous && {
    support: zoneOf(previous.structure.supports[0]),
    resistance: zoneOf(previous.structure.resistances[0])
  };
  const closeCrossed = previousZones ? sideReached(price.last, previousZones) : null;
  const kinds = ['support', 'resistance'];
  const closeTests = previousZones ? kinds.find(kind => isInside(price.last, previousZones[kind])) ?? null : null;
  return {
    direction: directionOf(price.changePct),
    previousDirection: previous ? directionOf(previous.price.changePct) : null,
    record: describeRecord(ctx),
    recordGapPct: -percentFrom(price.last, ath),
    isUseful,
    insideOf: kinds.find(kind => isInside(price.last, zones[kind])) ?? null,
    recentCrossed,
    recentIsNews: recentCrossed === null && Math.abs(recentGapPct) > DATED_PRICE_GAP_PCT,
    recentGapPct,
    previousZones,
    closeCrossed,
    closeTests,
    staysBetweenPreviousZones: Boolean(previous) && closeCrossed === null && closeTests === null
      && previousZones.support.price >= previous.price.last * (1 - USEFUL_LEVEL_PCT / 100)
      && previousZones.resistance.price <= previous.price.last * (1 + USEFUL_LEVEL_PCT / 100)
  };
}

// Every price in the reading is rounded; the exact values are in the boxes and in the table.
function describeWith(ctx) {
  const { f, quote } = ctx;
  const price = value => `${f.int(roundPrice(value))} ${quote}`;
  return { ...ctx, price, position: readPosition(ctx), month: monthNames(ctx.s.meta.asOf) };
}

function titlesFor({ f, s, position, month }, label) {
  const { direction, previousDirection, record, recordGapPct } = position;
  const when = inMonth(label);
  const isTelling = record && (recordGapPct < NEAR_RECORD_PCT || recordGapPct > FAR_FROM_RECORD_PCT);
  if (direction === 'flat') {
    return [
      `Bitcoin quasi fermo ${when}`,
      `${capitalize(when)} il prezzo di Bitcoin cambia poco`,
      `Bitcoin chiude ${label} vicino a dove era partito`,
      isTelling && `Bitcoin cambia poco ${when} e ${record}`
    ];
  }
  const words = MOVE_WORDS[direction];
  const size = Math.abs(s.price.changePct);
  const fraction = fractionOf(size);
  const linksToPrevious = previousDirection && previousDirection !== 'flat';
  const isContrast = direction === 'up' && recordGapPct > FAR_FROM_RECORD_PCT;
  return [
    `Bitcoin ${words.present} ${ofPercent(`${f.int(size)}%`)} ${when}`,
    `${capitalize(label)} in ${words.noun} per Bitcoin`,
    fraction && `Bitcoin ${words.gains} ${fraction} del suo valore ${when}`,
    linksToPrevious && (previousDirection === direction
      ? `Bitcoin ${words.present} ancora ${when}`
      : `Bitcoin ${words.present} ${when} dopo il ${MOVE_WORDS[previousDirection].noun} di ${month.previous}`),
    isTelling && `Bitcoin ${words.present} ${when} ${isContrast ? 'ma' : 'e'} ${record}`
  ];
}

export function beginnerTitle(ctx, usedTitles) {
  const reading = describeWith(ctx);
  const { name, year } = reading.month;
  const isFresh = title => title && !usedTitles.has(title);
  const fresh = titlesFor(reading, name).filter(isFresh);
  if (fresh.length) return ctx.pick(fresh);
  const withYear = titlesFor(reading, ctx.f.raw(`${name} ${year}`)).filter(isFresh);
  if (!withYear.length) throw new Error('Nessun titolo originale disponibile per questa analisi.');
  return ctx.pick(withYear);
}

function writeIntro({ s, f, quote, price, position, month, pickFresh }) {
  const period = f.raw(`${month.name} ${month.year}`);
  const meaning = quote === 'USDT' ? ' (un USDT vale circa un dollaro)' : '';
  const close = `circa ${price(s.price.last)}${meaning}`;
  if (position.direction === 'flat') {
    return pickFresh('beginner:intro:flat', [
      `${capitalize(inMonth(period))} il prezzo di Bitcoin è cambiato poco. Ha chiuso a ${close}, quasi come a fine ${month.previous}.`,
      `Un bitcoin costava ${close} alla fine di ${period}. Un mese prima, a fine ${month.previous}, costava quasi lo stesso.`,
      `${capitalize(period)} è finito quasi dove era cominciato. L'ultimo prezzo del mese è stato di ${close}.`,
      `Tra la fine di ${month.previous} e la fine di ${period} Bitcoin si è spostato poco. Il mese si è chiuso a ${close}.`
    ]);
  }
  const words = MOVE_WORDS[position.direction];
  const before = `${f.int(100)} ${quote}`;
  const after = f.int(100 + s.price.changePct);
  return pickFresh('beginner:intro:move', [
    `${capitalize(inMonth(period))} Bitcoin ${words.past}: ${before} in bitcoin a fine ${month.previous} ne valevano circa ${after} un mese dopo. Il prezzo ha chiuso a ${close}.`,
    `Chi aveva ${before} in bitcoin a fine ${month.previous} ne aveva circa ${after} a fine ${period}. Alla chiusura del mese un bitcoin costava ${close}.`,
    `Un bitcoin costava ${close} alla fine di ${period}, ${words.compared} che a fine ${month.previous}. In quel mese ${before} in bitcoin sono diventati circa ${after}.`,
    `${capitalize(period)} è stato un mese in ${words.noun} per Bitcoin, che ha chiuso a ${close}. Chi era partito con ${before} in bitcoin è arrivato a circa ${after}.`
  ]);
}

function describeCrossing({ s, price, position, month, pickFresh }) {
  const { closeCrossed, previousZones } = position;
  const { price: crossedPrice, origin } = previousZones[closeCrossed];
  const isDistinct = roundPrice(crossedPrice) !== roundPrice(s.price.last);
  const level = isDistinct ? `, intorno a ${price(crossedPrice)}` : '';
  if (closeCrossed === 'support') {
    return joinSentences([pickFresh('beginner:crossing:support', [
      `Bitcoin ha chiuso ${month.name} sotto il supporto indicato ${inMonth(month.previous)}${level}.`,
      `Il supporto indicato ${inMonth(month.previous)}${level}${level && ','} non ha tenuto: ${month.name} ha chiuso più in basso.`,
      `A fine ${month.name} il prezzo era sceso sotto il supporto indicato ${inMonth(month.previous)}${level}.`
    ]), DEFINITIONS.support[origin]]);
  }
  return joinSentences([pickFresh('beginner:crossing:resistance', [
    `Bitcoin ha chiuso ${month.name} sopra la resistenza indicata ${inMonth(month.previous)}${level}.`,
    `La resistenza indicata ${inMonth(month.previous)}${level}${level && ','} è stata superata: ${month.name} ha chiuso più in alto.`,
    `A fine ${month.name} il prezzo era salito sopra la resistenza indicata ${inMonth(month.previous)}${level}.`
  ]), DEFINITIONS.resistance[origin]]);
}

function describeMonthPath({ s, price, position, month, pickFresh }) {
  const { open, high, low, last } = s.price;
  const place = (last - low) / Math.max(1e-9, high - low);
  const isNearLow = place <= 0.2 && percentFrom(last, low) <= MONTH_EXTREME_PCT;
  const isNearHigh = place >= 0.8 && percentFrom(high, last) <= MONTH_EXTREME_PCT;
  const recovered = position.direction === 'up' && percentFrom(low, open) < -WICK_PCT;
  const faded = position.direction === 'down' && percentFrom(high, open) > WICK_PCT;
  // The tested zone brings one more price into the reading, so the month extremes go without theirs.
  const showsExtremes = !position.closeTests;
  const amount = value => (showsExtremes ? `, circa ${price(value)}` : '');
  return pickFresh('beginner:path', [
    isNearLow && `Bitcoin ha chiuso ${month.name} vicino al prezzo più basso del mese${amount(low)}.`,
    isNearHigh && `Bitcoin ha chiuso ${month.name} vicino al prezzo più alto del mese${amount(high)}.`,
    showsExtremes && recovered && `Durante ${month.name} il prezzo è sceso fino a circa ${price(low)}, ma ha chiuso più in alto di dove era partito.`,
    showsExtremes && faded && `${capitalize(inMonth(month.name))} il prezzo è salito fino a circa ${price(high)}, ma ha chiuso più in basso di dove era partito.`,
    !isNearLow && place < 0.5 && `Il prezzo di fine ${month.name} è più vicino al minimo del mese che al massimo.`,
    !isNearHigh && place >= 0.5 && `Il prezzo di fine ${month.name} è più vicino al massimo del mese che al minimo.`
  ]);
}

function describeActivity({ s, month, pickFresh }) {
  const swing = (s.price.high - s.price.low) / s.volatility.atr;
  if (swing >= 1.25) {
    return pickFresh('beginner:wild', [
      `Per Bitcoin ${month.name} è stato un mese più agitato della media recente.`,
      `Il prezzo di ${month.name} ha oscillato più che nella media degli ultimi mesi.`
    ]);
  }
  if (swing <= 0.75) {
    return pickFresh('beginner:calm', [
      `Per Bitcoin ${month.name} è stato un mese più tranquillo della media recente.`,
      `Il prezzo di ${month.name} ha oscillato meno che nella media degli ultimi mesi.`
    ]);
  }
  return '';
}

function compareWithPreviousMonth({ position, month, pickFresh }) {
  const { direction, previousDirection } = position;
  if (!previousDirection || direction === 'flat') return '';
  if (previousDirection === 'flat') return `Il mese prima, ${month.previous}, era stato quasi fermo.`;
  const { noun } = MOVE_WORDS[previousDirection];
  if (previousDirection === direction) {
    return pickFresh('beginner:previous:same', [
      `Anche ${month.previous} era finito in ${noun}.`,
      `Con ${month.previous}, sono almeno due mesi di fila in ${noun}.`
    ]);
  }
  return pickFresh('beginner:previous:opposite', [
    `${capitalize(month.previous)} invece era finito in ${noun}.`,
    `Il mese arriva dopo il ${noun} di ${month.previous}.`
  ]);
}

function writeRecentPrice({ s, f, price, position, pickFresh }) {
  if (!position.recentIsNews) return '';
  const day = f.raw(onDay(s.cycle.asOf));
  const recent = price(s.cycle.price);
  const isHigher = position.recentGapPct > 0;
  return pickFresh('beginner:recent', [
    `${capitalize(day)} il prezzo era già ${isHigher ? 'salito' : 'sceso'} a circa ${recent}.`,
    `Dopo la fine del mese il prezzo si è mosso ancora: ${day} era a circa ${recent}.`
  ]);
}

function writeWhatHappened(reading) {
  const mainFact = reading.position.closeCrossed ? describeCrossing(reading) : describeMonthPath(reading);
  const context = joinSentences([compareWithPreviousMonth(reading), describeActivity(reading)]);
  return joinParagraphs([mainFact, context, writeRecentPrice(reading)]);
}

function writeAverage({ s, f, price, month, pickFresh }) {
  if (!s.cycle) return '';
  const { wma200, asOf } = s.cycle;
  const { open, last } = s.price;
  const isDated = daysAfterMonth(s.meta.asOf, asOf) > AVERAGE_DATE_TOLERANCE_DAYS;
  const value = `intorno a ${price(wma200)}${isDated ? ` ${f.raw(onDay(asOf))}` : ''}`;
  if (Math.abs(percentFrom(last, wma200)) <= ON_AVERAGE_PCT) {
    return pickFresh('beginner:average:on', [
      `A fine ${month.name} il prezzo era quasi uguale al${AVERAGE}, ${value}.`,
      `Bitcoin ha chiuso ${month.name} a poca distanza dal${AVERAGE}, ${value}.`
    ]);
  }
  const isAbove = last > wma200;
  const side = isAbove ? 'sopra' : 'sotto';
  if (isAbove !== open > wma200) {
    return pickFresh('beginner:average:crossed', [
      `Durante ${month.name} Bitcoin è ${isAbove ? 'salito' : 'sceso'} ${side} ${AVERAGE}, ${value}.`,
      `Bitcoin aveva cominciato ${month.name} ${isAbove ? 'sotto' : 'sopra'} ${AVERAGE}, ${value}. Lo ha chiuso ${side}.`
    ]);
  }
  return pickFresh('beginner:average:side', [
    `Il prezzo ha chiuso ${month.name} ${side} ${AVERAGE}, ${value}.`,
    `Alla fine di ${month.name} il prezzo resta ${side} ${AVERAGE}, ${value}.`,
    `Il prezzo di fine ${month.name} è più ${isAbove ? 'alto' : 'basso'} del${AVERAGE}, ${value}.`,
    `Come a inizio mese, il prezzo è ${side} ${AVERAGE}, ${value}.`
  ]);
}

function writeRecord({ s, position, month, pickFresh }) {
  const { record } = position;
  if (!record) return '';
  const longChange = s.price.change20BarsPct;
  const comparison = !s.cycle && Math.abs(longChange) > FLAT_PCT
    ? `Venti mesi prima di ${month.name} costava di ${longChange > 0 ? 'meno' : 'più'}.` : '';
  return joinSentences([pickFresh('beginner:record', [
    `A fine ${month.name} Bitcoin ${record}.`,
    `Il prezzo di fine ${month.name} ${record}.`,
    `Con la chiusura di ${month.name}, Bitcoin ${record}.`
  ]), comparison]);
}

function writeScarcity({ f, position, pickFresh }) {
  if (position.closeCrossed || position.recentCrossed || position.recentIsNews) return '';
  const supply = `${f.int(21)} milioni`;
  return pickFresh('beginner:scarcity', [
    `I bitcoin non saranno mai più di ${supply}: per questo alcuni li considerano un modo per conservare valore nel tempo.`,
    `Esiste un tetto di ${supply} di bitcoin, e chi li vede come riserva di valore parte da questo limite.`,
    'Circa ogni quattro anni l\'halving dimezza i nuovi bitcoin creati, quindi la loro quantità cresce sempre più lentamente.'
  ]);
}

function writeLongTerm(reading) {
  const { s, position, pickFresh } = reading;
  const average = writeAverage(reading);
  const record = writeRecord(reading);
  const averageCrossed = Boolean(s.cycle) && (s.price.last > s.cycle.wma200) !== (s.price.open > s.cycle.wma200);
  const opening = averageCrossed ? 'average'
    : position.recordGapPct < NEAR_RECORD_PCT ? 'record'
      : pickFresh('beginner:horizon', ['average', 'record']);
  const facts = opening === 'average' ? [average, record] : [record, average];
  return joinParagraphs([joinSentences(facts), writeScarcity(reading)]);
}

const LEVEL_WORDS = {
  support: {
    side: 'Sotto', a: 'un supporto', of: 'di supporto', as: 'supporto', that: 'il supporto indicato',
    test: 'lo sta mettendo alla prova', broken: 'era già sceso sotto questa zona', flipped: 'superata'
  },
  resistance: {
    side: 'Sopra', a: 'una resistenza', of: 'di resistenza', as: 'resistenza', that: 'la resistenza indicata',
    test: 'la sta mettendo alla prova', broken: 'aveva già superato questa zona', flipped: 'persa'
  }
};

function describeLocation({ price, zones, position, month, pickFresh }, kind) {
  const { closeCrossed, closeTests, insideOf, previousZones } = position;
  const words = LEVEL_WORDS[kind];
  const level = price(zones[kind].price);
  if (closeTests && overlaps(zones[kind], previousZones[closeTests])) {
    return closeTests === kind ? '' : `A fine ${month.name} il calcolo automatico indica la stessa zona come ${words.as}.`;
  }
  if (insideOf === kind) {
    return pickFresh(`beginner:${kind}:inside`, [
      `Il prezzo di fine ${month.name} è già dentro una zona ${words.of}, intorno a ${level}.`,
      `Alla chiusura di ${month.name} il prezzo si trova in una zona ${words.of}, intorno a ${level}.`
    ]);
  }
  if (closeCrossed && closeCrossed !== kind && overlaps(zones[kind], previousZones[closeCrossed])) {
    return pickFresh(`beginner:${kind}:flipped`, [
      `La zona ${words.flipped} ${inMonth(month.name)}, intorno a ${level}, ora è indicata come ${words.as}.`,
      `Intorno a ${level}, la zona ${words.flipped} ${inMonth(month.name)} diventa ${words.a}.`
    ]);
  }
  return pickFresh(`beginner:${kind}`, [
    `${words.side} la chiusura di ${month.name} c'è ${words.a} intorno a ${level}.`,
    `Intorno a ${level} il calcolo automatico indica ${words.a}.`,
    `Il calcolo automatico colloca ${words.a} intorno a ${level}, ${words.side.toLowerCase()} la chiusura.`
  ]);
}

// A definition already given for the previous month's zone of the same kind and origin is not repeated.
function definitionFor({ zones, position }, kind) {
  const { closeCrossed, closeTests, previousZones, isUseful } = position;
  const alreadyDefined = [closeCrossed, closeTests].includes(kind);
  if (!isUseful[kind]) return alreadyDefined ? '' : DEFINITIONS[kind].unknown;
  const { origin } = zones[kind];
  return alreadyDefined && previousZones[kind].origin === origin ? '' : DEFINITIONS[kind][origin];
}

function writeLevel(reading, kind) {
  const { s, f, price, zones, position, month, pickFresh } = reading;
  const words = LEVEL_WORDS[kind];
  const definition = definitionFor(reading, kind);
  if (!position.isUseful[kind]) {
    return joinSentences([pickFresh(`beginner:${kind}:far`, [
      `${words.side} la chiusura di ${month.name} il calcolo automatico non indica ${words.a} utile a poca distanza.`,
      `Per ${month.name} il calcolo automatico non trova ${words.a} utile a poca distanza dalla chiusura.`
    ]), definition]);
  }
  const location = describeLocation(reading, kind);
  const context = location && definition;
  if (position.recentCrossed !== kind) return joinSentences([location, context]);
  const recent = price(s.cycle.price);
  const amount = position.closeTests || recent === price(zones[kind].price) ? '' : `: era a circa ${recent}`;
  return joinSentences([location, context, `${capitalize(f.raw(onDay(s.cycle.asOf)))} il prezzo ${words.broken}${amount}.`]);
}

function describeContinuity({ price, position, month, pickFresh }) {
  const { closeTests, previousZones } = position;
  if (closeTests) {
    const words = LEVEL_WORDS[closeTests];
    const zone = previousZones[closeTests];
    return joinSentences([
      `${capitalize(month.name)} ha chiuso dentro ${words.that} ${inMonth(month.previous)}, intorno a ${price(zone.price)}: ${words.test}.`,
      DEFINITIONS[closeTests][zone.origin]
    ]);
  }
  if (!position.staysBetweenPreviousZones) return '';
  return pickFresh('beginner:continuity', [
    `${capitalize(month.name)} ha chiuso tra le due zone di prezzo indicate ${inMonth(month.previous)}.`,
    `Le due zone di prezzo indicate ${inMonth(month.previous)} hanno tenuto: ${month.name} ha chiuso nel mezzo.`
  ]);
}

function describeWhatWouldChange({ position, pickFresh }) {
  const { isUseful, insideOf } = position;
  if (isUseful.support && isUseful.resistance) {
    return pickFresh('beginner:change:both', [
      'Una chiusura mensile oltre una di queste due zone cambierebbe la lettura.',
      'La lettura cambia se un mese chiude sotto il supporto o sopra la resistenza.',
      !insideOf && 'Finché i mesi chiudono tra il supporto e la resistenza, la lettura resta simile.'
    ]);
  }
  if (isUseful.support) {
    return pickFresh('beginner:change:support', [
      'Un mese chiuso sotto il supporto sarebbe un segno di debolezza.',
      'La lettura peggiorerebbe con una chiusura mensile sotto il supporto.'
    ]);
  }
  if (isUseful.resistance) {
    return pickFresh('beginner:change:resistance', [
      'Un mese chiuso sopra la resistenza sarebbe un segno di forza.',
      'La lettura migliorerebbe con una chiusura mensile sopra la resistenza.'
    ]);
  }
  return '';
}

function writeWhatToWatch(reading) {
  const { supDist, resDist, position, pickFresh } = reading;
  const closest = supDist <= resDist ? 'support' : 'resistance';
  const opening = position.insideOf ?? position.recentCrossed ?? closest;
  const other = opening === 'support' ? 'resistance' : 'support';
  const disclaimer = pickFresh('beginner:disclaimer', [
    'Questa lettura è solo informativa, senza previsioni o consigli di investimento.',
    'Sono dati passati, senza previsioni o consigli di investimento.'
  ]);
  return joinParagraphs([
    position.recentCrossed && !position.closeTests ? '' : describeContinuity(reading),
    writeLevel(reading, opening),
    writeLevel(reading, other),
    describeWhatWouldChange(reading),
    disclaimer
  ]);
}

function glossaryFor(texts) {
  const reading = texts.join(' ').toLowerCase();
  return Object.entries(glossary)
    .filter(([term]) => reading.includes(term.toLowerCase()))
    .map(([term, meaning]) => ({ term, meaning }));
}

export function writeBeginnerReading(ctx) {
  const reading = describeWith(ctx);
  const intro = writeIntro(reading);
  const bodies = [writeWhatHappened(reading), writeLongTerm(reading), writeWhatToWatch(reading)];
  return {
    intro,
    sections: SECTION_TITLES.map((title, index) => ({ title, body: bodies[index] })),
    glossary: glossaryFor([intro, ...bodies])
  };
}

export function beginnerNewsIntro({ s, f, pickFresh }) {
  const { name, year } = monthNames(s.meta.asOf);
  const period = f.raw(`${name} ${year}`);
  return pickFresh('beginner:news', [
    `Qui trovi alcune notizie uscite ${inMonth(period)}. Servono come contesto e non vanno lette come la causa dei movimenti del prezzo.`,
    `Queste notizie sono uscite ${inMonth(period)}. Danno un contesto al mese, ma i dati non dicono che abbiano causato i movimenti del prezzo.`
  ]);
}
