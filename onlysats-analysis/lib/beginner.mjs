// Beginner reading: three fixed sections in plain Italian, chosen from the data and measured by lib/readability.mjs.
// s.price.last is the month close; s.cycle.price is a daily price at s.cycle.asOf. Distances are always taken
// from the month close, and the daily price only appears next to its own date.
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const SECTION_TITLES = ['Cosa è successo', 'Dove siamo nel lungo periodo', 'Cosa osservare'];

const FLAT_PCT = 2;
const DATED_PRICE_GAP_PCT = 0.5;
const ON_RECORD_PCT = 0.5;
const NEAR_RECORD_PCT = 8;
const ON_AVERAGE_PCT = 2;
const TOUCHING_LEVEL_PCT = 2;
const NEAR_LEVEL_PCT = 10;
const FAR_LEVEL_PCT = 35;
const VERY_FAR_LEVEL_PCT = 60;

const glossary = {
  'Chiusura': 'L\'ultimo prezzo del periodo. Quella mensile è il prezzo alla fine dell\'ultimo giorno del mese.',
  'USDT': 'Una moneta digitale che segue il valore del dollaro.',
  'Supporto': 'Zona di prezzo dove in passato sono arrivati compratori. Può cedere.',
  'Resistenza': 'Zona di prezzo dove in passato sono arrivati venditori. Può essere superata.',
  'Halving': 'Il dimezzamento dei nuovi bitcoin creati con ogni blocco. Avviene circa ogni quattro anni.',
  'Riserva di valore': 'Un bene usato per conservare ricchezza nel tempo. Il prezzo di Bitcoin può comunque oscillare molto.'
};

const capitalize = text => text[0].toUpperCase() + text.slice(1);
const joinSentences = sentences => sentences.filter(Boolean).join(' ');
const joinParagraphs = blocks => blocks.filter(Boolean).join('\n\n');
const percentFrom = (value, reference) => (value / reference - 1) * 100;

function articleFor(percent) {
  if (/^0/.test(percent)) return { the: 'lo ', of: 'dello ' };
  if (/^(?:8|1(?!\d)|11(?!\d))/.test(percent)) return { the: 'l\'', of: 'dell\'' };
  return { the: 'il ', of: 'del ' };
}
const thePercent = percent => articleFor(percent).the + percent;
const ofPercent = percent => articleFor(percent).of + percent;

function monthNames(asOfSeconds) {
  const date = new Date(asOfSeconds * 1000);
  const index = date.getUTCMonth();
  return { name: MONTHS[index], previous: MONTHS[(index + 11) % 12], year: date.getUTCFullYear() };
}
const inMonth = name => (/^a/.test(name) ? 'ad ' : 'a ') + name;

function onDay(isoDate) {
  const [year, month, day] = String(isoDate).slice(0, 10).split('-').map(Number);
  const article = day === 8 || day === 11 ? 'l\'' : 'il ';
  return `${article}${day === 1 ? '1°' : day} ${MONTHS[month - 1]} ${year}`;
}

function describeMove(changePct) {
  const size = Math.abs(changePct);
  const direction = size < FLAT_PCT ? 'flat' : changePct > 0 ? 'up' : 'down';
  const strength = size < 5 ? 'lieve' : size < 10 ? 'moderato' : size < 20 ? 'netto' : 'forte';
  const fraction = size >= 22.5 && size <= 27.5 ? 'circa un quarto'
    : size >= 18.5 && size <= 21.5 ? 'circa un quinto'
      : size >= 9 && size <= 11 ? 'circa un decimo' : null;
  return { direction, strength, fraction, size };
}

const MOVE_WORDS = {
  up: { noun: 'rialzo', present: 'sale', past: 'è salito', gained: 'ha guadagnato', gains: 'guadagna', compared: 'in più' },
  down: { noun: 'calo', present: 'scende', past: 'è sceso', gained: 'ha perso', gains: 'perde', compared: 'in meno' }
};

function readPosition({ s, ath, support, resistance }) {
  const { cycle, price } = s;
  const recent = cycle?.price ?? null;
  const recentAboveResistance = recent !== null && recent > resistance;
  const recentBelowSupport = recent !== null && recent < support;
  const recentCrossedAverage = Boolean(cycle) && (recent > cycle.wma200) !== (price.last > cycle.wma200);
  return {
    averageGapPct: cycle ? percentFrom(price.last, cycle.wma200) : null,
    recordGapPct: percentFrom(price.last, ath),
    recordAfterMonth: Boolean(cycle) && recent > price.last && recent >= ath,
    recent,
    recentGapPct: recent === null ? 0 : percentFrom(recent, price.last),
    recentDay: cycle ? onDay(cycle.asOf) : null,
    recentAboveResistance,
    recentBelowSupport,
    recentCrossedAverage,
    recentChangesPicture: recentAboveResistance || recentBelowSupport || recentCrossedAverage
  };
}

function titlesFor({ f, s }, position, label) {
  const move = describeMove(s.price.changePct);
  const when = inMonth(label);
  const above = position.averageGapPct > 0;
  const but = contrast => (contrast ? 'ma' : 'e');
  const context = [];
  if (position.recordGapPct >= -NEAR_RECORD_PCT) context.push('e chiude vicino al record');
  else if (position.recordGapPct <= -FAR_LEVEL_PCT) context.push(`${but(move.direction === 'up')} resta lontano dal record`);
  if (position.averageGapPct !== null && Math.abs(position.averageGapPct) > ON_AVERAGE_PCT) {
    const contrast = move.direction === (above ? 'down' : 'up');
    context.push(`${but(contrast)} chiude ${above ? 'sopra' : 'sotto'} la media di lungo periodo`);
  }
  if (move.direction === 'flat') {
    return [
      `Bitcoin quasi fermo ${when}`,
      `${capitalize(when)} il prezzo di Bitcoin cambia poco`,
      `Bitcoin chiude ${label} vicino a dove era partito`,
      ...context.map(text => `Bitcoin cambia poco ${when} ${text}`)
    ];
  }
  const words = MOVE_WORDS[move.direction];
  const percent = `${f.int(move.size)}%`;
  return [
    `Bitcoin ${words.present} ${ofPercent(percent)} ${when}`,
    `${capitalize(label)} in ${words.noun} ${move.strength} per Bitcoin`,
    ...(move.fraction ? [`Bitcoin ${words.gains} ${move.fraction} del suo valore ${when}`] : []),
    ...context.map(text => `Bitcoin ${words.present} ${when} ${text}`)
  ];
}

export function beginnerTitle(ctx, usedTitles) {
  const { f, s, pick } = ctx;
  const position = readPosition(ctx);
  const { name, year } = monthNames(s.meta.asOf);
  const isFresh = title => !usedTitles.has(title);
  const fresh = titlesFor(ctx, position, name).filter(isFresh);
  if (fresh.length) return pick(fresh);
  const withYear = titlesFor(ctx, position, f.raw(`${name} ${year}`)).filter(isFresh);
  if (!withYear.length) throw new Error('Nessun titolo originale disponibile per questa analisi.');
  return pick(withYear);
}

function introContext({ recordGapPct, averageGapPct }) {
  if (recordGapPct >= -ON_RECORD_PCT) return 'È in pratica il suo prezzo più alto.';
  if (recordGapPct >= -NEAR_RECORD_PCT) return 'È un prezzo vicino al record.';
  if (averageGapPct === null) return 'Era ancora sotto il suo massimo.';
  if (Math.abs(averageGapPct) <= ON_AVERAGE_PCT) return 'Il mese finisce quasi sulla media di lungo periodo.';
  return `Il mese finisce ${averageGapPct > 0 ? 'sopra' : 'sotto'} la media di lungo periodo.`;
}

function flatDifference(f, changePct) {
  const percent = f.abs(changePct);
  if (percent === '0,0%') return 'quasi lo stesso prezzo di un mese prima';
  return `${thePercent(percent)} ${changePct > 0 ? 'in più' : 'in meno'} rispetto a un mese prima`;
}

function writeIntro({ s, f, px, quote, pickFresh }, position, month) {
  const move = describeMove(s.price.changePct);
  const period = f.raw(`${month.name} ${month.year}`);
  const close = quote === 'USDT' ? `${px} (un USDT vale circa un dollaro)` : px;
  const context = introContext(position);
  if (move.direction === 'flat') {
    const difference = flatDifference(f, s.price.changePct);
    return pickFresh('beginner:intro:flat', [
      `${capitalize(inMonth(period))} il prezzo di Bitcoin è cambiato poco. Ha chiuso il mese a ${close}, ${difference}. ${context}`,
      `Bitcoin ha chiuso ${period} a ${close}, ${difference}. ${context}`,
      `Un bitcoin costava ${close} alla fine di ${period}, ${difference}. ${context}`,
      `${capitalize(period)} è finito quasi dove era cominciato. L'ultimo prezzo del mese è stato ${close}, ${difference}. ${context}`
    ]);
  }
  const words = MOVE_WORDS[move.direction];
  const percent = f.abs(move.size);
  return pickFresh('beginner:intro:move', [
    `${capitalize(inMonth(period))} Bitcoin ${words.past} ${ofPercent(percent)}. Ha chiuso il mese a ${close}. ${context}`,
    `Bitcoin ha chiuso ${period} a ${close}. In un mese ${words.gained} ${thePercent(percent)} del suo valore. ${context}`,
    `${capitalize(period)} si è chiuso in ${words.noun} per Bitcoin, che ${words.past} ${ofPercent(percent)}. A fine mese un bitcoin costava ${close}. ${context}`,
    `Un bitcoin costava ${close} alla fine di ${period}, ${thePercent(percent)} ${words.compared} rispetto a un mese prima. ${context}`
  ]);
}

function writeMove({ s, f, quote, pickFresh }, month) {
  const move = describeMove(s.price.changePct);
  if (move.direction === 'flat') {
    return pickFresh('beginner:move:flat', [
      `Tra la fine di ${month.previous} e la fine di ${month.name} il prezzo è rimasto quasi lo stesso.`,
      `Chi ha guardato il prezzo solo a fine ${month.previous} e a fine ${month.name} ha visto quasi la stessa cifra.`
    ]);
  }
  const { noun } = MOVE_WORDS[move.direction];
  const before = `${f.int(100)} ${quote}`;
  const after = f.int(100 + s.price.changePct);
  return pickFresh('beginner:move', [
    `È stato un ${noun} ${move.strength}. Chi aveva ${before} in bitcoin a fine ${month.previous} ne aveva circa ${after} a fine ${month.name}.`,
    `Il ${noun} è stato ${move.strength}: ${before} in bitcoin a fine ${month.previous} sono diventati circa ${after} a fine ${month.name}.`,
    `Chi aveva ${before} in bitcoin a fine ${month.previous} ne aveva circa ${after} un mese dopo. È un ${noun} ${move.strength}.`
  ]);
}

function writeRange({ s, f, q, pickFresh }, { recentChangesPicture }) {
  const { high, low, last } = s.price;
  const closePosition = (last - low) / Math.max(1e-9, high - low);
  const place = closePosition <= 0.4 ? 'più vicino al minimo'
    : closePosition >= 0.6 ? 'più vicino al massimo' : 'circa a metà strada';
  const range = pickFresh('beginner:range', [
    `Durante il mese il prezzo si è mosso tra ${f.int(low)} e ${q(high)}, e ha chiuso ${place}.`,
    `Nel mese il prezzo ha toccato un minimo di ${f.int(low)} e un massimo di ${q(high)}. Ha chiuso ${place}.`
  ]);
  return joinSentences([range, recentChangesPicture ? '' : describeActivity(s)]);
}

function describeActivity({ price, volatility, volume }) {
  const swing = (price.high - price.low) / volatility.atr;
  if (swing >= 1.25) return 'Le oscillazioni sono state più ampie del solito.';
  if (swing <= 0.75) return 'Le oscillazioni sono state più piccole del solito.';
  if (volume.vsSma20 >= 1.4) return 'Si è scambiato molto più della media.';
  if (Number.isFinite(volume.vsSma20) && volume.vsSma20 <= 0.6) return 'Si è scambiato molto meno della media.';
  return '';
}

function writeRecentPrice({ q, f }, { recent, recentGapPct, recentDay }, month) {
  if (Math.abs(recentGapPct) <= DATED_PRICE_GAP_PCT) return '';
  const distance = Math.abs(recentGapPct) < 3 ? 'poco ' : '';
  return `${capitalize(f.raw(recentDay))} il prezzo era a ${q(recent)}, ${distance}più ${recentGapPct > 0 ? 'alto' : 'basso'} della chiusura di ${month.name}.`;
}

function writeAverage({ s, f, q, pickFresh }, position, month) {
  if (position.averageGapPct === null) return '';
  const { averageGapPct, recentCrossedAverage, recentDay } = position;
  const average = q(s.cycle.wma200);
  const day = capitalize(f.raw(recentDay));
  const above = averageGapPct > 0;
  const recentSide = recentCrossedAverage ? `Quel giorno il prezzo era già ${above ? 'sotto' : 'sopra'} la media.` : '';
  if (Math.abs(averageGapPct) <= ON_AVERAGE_PCT) {
    return joinSentences([`A fine ${month.name} Bitcoin era quasi sulla sua media di circa quattro anni. ${day} la media era a ${average}.`, recentSide]);
  }
  const side = above ? 'sopra' : 'sotto';
  const gap = `${thePercent(f.abs(averageGapPct))} più in ${above ? 'alto' : 'basso'}`;
  return joinSentences([
    pickFresh('beginner:average', [
      `A fine ${month.name} Bitcoin era ${side} la sua media di circa quattro anni. ${day} la media era a ${average}: la chiusura del mese è ${gap}.`,
      `Bitcoin ha chiuso il mese ${side} il prezzo medio degli ultimi quattro anni circa, che ${f.raw(recentDay)} era ${average}. La chiusura è ${gap}.`
    ]),
    recentSide
  ]);
}

function writeRecord({ s, f, q, ath, pickFresh }, position, month) {
  const { recordGapPct, recordAfterMonth } = position;
  const gap = () => `${thePercent(f.abs(recordGapPct))} più in basso`;
  if (!s.cycle) {
    const longChange = s.price.change20BarsPct;
    const comparison = Number.isFinite(longChange)
      ? `Rispetto a venti mesi prima, il prezzo è più ${longChange >= 0 ? 'alto' : 'basso'} ${ofPercent(f.abs(longChange))}.` : '';
    return joinSentences([`Il prezzo più alto nei dati raccolti è ${q(ath)}, e la chiusura di ${month.name} è ${gap()}.`, comparison]);
  }
  if (recordAfterMonth) return `Dopo fine mese Bitcoin ha segnato un nuovo record, a ${q(ath)}: ${month.name} aveva chiuso ${gap()}.`;
  if (recordGapPct >= -ON_RECORD_PCT) return `Il mese è finito in pratica sul record: la chiusura giornaliera più alta è ${q(ath)}.`;
  if (recordGapPct >= -NEAR_RECORD_PCT) return `Il record è vicino: la chiusura giornaliera più alta è ${q(ath)}, e quella di fine ${month.name} è ${gap()}.`;
  return pickFresh('beginner:record', [
    `La chiusura giornaliera più alta finora è ${q(ath)}. Quella di fine ${month.name} è ${gap()}.`,
    `Il record di chiusura giornaliera è ${q(ath)}: il prezzo di fine ${month.name} è ${gap()}.`
  ]);
}

function writeScarcity({ f, pickFresh }) {
  const supply = `${f.int(21)} milioni`;
  return pickFresh('beginner:scarcity', [
    `I bitcoin saranno al massimo ${supply}, e circa ogni quattro anni l'halving dimezza la creazione di quelli nuovi. Per questa scarsità c'è chi li considera una riserva di valore.`,
    `Non potranno esistere più di ${supply} di bitcoin, e l'halving ne dimezza la creazione circa ogni quattro anni. Chi li vede come riserva di valore parte da questa scarsità.`
  ]);
}

function describeDistance(distancePct) {
  if (distancePct < TOUCHING_LEVEL_PCT) return 'touching';
  if (distancePct <= NEAR_LEVEL_PCT) return 'near';
  if (distancePct <= FAR_LEVEL_PCT) return 'middle';
  return distancePct <= VERY_FAR_LEVEL_PCT ? 'far' : 'veryFar';
}

function writeSupport({ f, q, support, supDist, pickFresh }, { recentBelowSupport, recentDay }) {
  const gap = `${thePercent(f.abs(supDist))} più in basso`;
  const location = {
    touching: `Appena sotto la chiusura c'è un supporto, intorno a ${q(support)}.`,
    near: `Poco sotto la chiusura c'è un supporto, intorno a ${q(support)} (${gap}).`,
    middle: `Sotto la chiusura, il primo supporto è intorno a ${q(support)}, ${gap}.`,
    far: `Sotto la chiusura, il primo supporto è lontano, intorno a ${q(support)}, ${gap}.`,
    veryFar: `Sotto la chiusura, il primo supporto è molto lontano, intorno a ${q(support)}, ${gap}.`
  }[describeDistance(supDist)];
  const meaning = pickFresh('beginner:support', [
    'Lì in passato chi comprava ha frenato la discesa.',
    'In passato, in quella zona, sono arrivati compratori.'
  ]);
  const crossed = recentBelowSupport ? `${capitalize(f.raw(recentDay))} il prezzo era già sotto questa zona.` : '';
  return joinSentences([location, meaning, crossed]);
}

function writeResistance({ f, q, resistance, resDist, pickFresh }, { recentAboveResistance, recentDay }) {
  const gap = `${thePercent(f.abs(resDist))} più in alto`;
  const location = {
    touching: `Appena sopra la chiusura c'è una resistenza, intorno a ${q(resistance)}.`,
    near: `Poco sopra la chiusura c'è una resistenza, intorno a ${q(resistance)} (${gap}).`,
    middle: `Sopra la chiusura, la prima resistenza è intorno a ${q(resistance)}, ${gap}.`,
    far: `Sopra la chiusura, la prima resistenza è lontana, intorno a ${q(resistance)}, ${gap}.`,
    veryFar: `Sopra la chiusura, la prima resistenza è molto lontana, intorno a ${q(resistance)}, ${gap}.`
  }[describeDistance(resDist)];
  const meaning = pickFresh('beginner:resistance', [
    'Lì in passato chi vendeva ha frenato la salita.',
    'In passato, in quella zona, sono arrivati venditori.'
  ]);
  const crossed = recentAboveResistance ? `${capitalize(f.raw(recentDay))} il prezzo aveva già superato questa zona.` : '';
  return joinSentences([location, meaning, crossed]);
}

function writeWhatWouldChange({ supDist, resDist, pickFresh }) {
  const supportIsFar = supDist > FAR_LEVEL_PCT;
  const resistanceIsFar = resDist > FAR_LEVEL_PCT;
  const signal = supportIsFar && resistanceIsFar
    ? 'Il prezzo può muoversi molto prima di arrivare a una di queste zone.'
    : supportIsFar
      ? 'Nei prossimi mesi conta soprattutto la resistenza: chiudere un mese sopra quella zona sarebbe un segno di forza.'
      : resistanceIsFar
        ? 'Nei prossimi mesi conta soprattutto il supporto: chiudere un mese sotto quella zona sarebbe un segno di debolezza.'
        : 'Chiudere un mese sopra la resistenza sarebbe un segno di forza, sotto il supporto di debolezza.';
  const disclaimer = pickFresh('beginner:disclaimer', [
    'Questa lettura è solo informativa, senza previsioni o consigli di investimento.',
    'Sono dati passati, senza previsioni o consigli di investimento.'
  ]);
  return joinSentences([signal, disclaimer]);
}

function glossaryFor(texts) {
  const reading = texts.join(' ').toLowerCase();
  return Object.entries(glossary)
    .filter(([term]) => reading.includes(term.toLowerCase()))
    .map(([term, meaning]) => ({ term, meaning }));
}

export function writeBeginnerReading(ctx) {
  const month = monthNames(ctx.s.meta.asOf);
  const position = readPosition(ctx);
  const intro = writeIntro(ctx, position, month);
  const bodies = [
    joinParagraphs([writeMove(ctx, month), writeRange(ctx, position), writeRecentPrice(ctx, position, month)]),
    joinParagraphs([writeAverage(ctx, position, month), writeRecord(ctx, position, month), writeScarcity(ctx)]),
    joinParagraphs([writeSupport(ctx, position), writeResistance(ctx, position), writeWhatWouldChange(ctx)])
  ];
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
