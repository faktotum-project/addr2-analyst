// Narrative angles. Each story reads one aspect of the report, says how notable it is (salience),
// and offers several phrasings for a beginner and a pro reader. Numbers come only from ctx.s (the
// btc-ta summary) through the ctx.f formatters; nothing here predicts or explains a price move.
const where = (price, level) => price >= level ? 'sopra' : 'sotto';

export const stories = [
  {
    key: 'momentum_move',
    glossary: ['Candela'],
    salience: ({ s, p }) => Math.min(1, Math.abs(s.price.changePct) / p.bigMove) * 0.95,
    build({ s, f, p, q, pick, px, up }) {
      const change = s.price.changePct;
      const size = Math.abs(change) < p.bigMove / 3 ? 'contenuto' : Math.abs(change) < p.bigMove ? 'marcato' : 'ampio';
      const move = f.abs(change);
      const spread = (s.price.high - s.price.low) / s.price.low * 100;
      const closePos = Math.round((s.price.last - s.price.low) / (s.price.high - s.price.low) * 100);
      const atrTimes = (s.price.high - s.price.low) / s.volatility.atr;
      return {
        title: up
          ? [`Bitcoin sale del ${move} in ${p.a}, ma il quadro va ancora confermato`, `Passo avanti del ${move}: cosa dicono i numeri ${p.of}`, `${p.Cap} chiude a ${f.pct(change)}: la spinta c'è, i livelli decideranno`]
          : [`Bitcoin cede il ${move} in ${p.a}: cosa resta in piedi`, `Passo indietro del ${move}: i numeri ${p.of} da leggere con calma`, `${p.Cap} si chiude a ${f.pct(change)}: conta la tenuta dei supporti`],
        lead: pick([
          `${p.Cap} si è chiusa con un movimento ${size} ${up ? 'al rialzo' : 'al ribasso'}.`,
          `Il movimento ${p.of} è stato ${size}, ${up ? 'al rialzo' : 'al ribasso'}.`
        ]),
        beginner: {
          title: pick(['Il movimento ' + p.of, 'Com\'è andata ' + p.in, 'Il punto di partenza: la candela']),
          body: pick([
            `Rispetto a ${p.prev}, Bitcoin ha ${up ? 'guadagnato' : 'perso'} il ${move}, chiudendo a ${px}. È un movimento ${size}: ${up ? 'in quel periodo ha pesato di più chi comprava' : 'in quel periodo ha pesato di più chi vendeva'}, ma da solo non dice cosa accadrà dopo.`,
            `Nel corso ${p.of} il prezzo è partito da ${q(s.price.open)} e ha chiuso a ${px}, con un massimo a ${q(s.price.high)} e un minimo a ${q(s.price.low)}. Tra i due estremi c'è stato uno scarto del ${f.abs(spread)}: la chiusura dice dove si è fermato il movimento, non dove andrà.`
          ])
        },
        pro: {
          title: pick(['Barra e range', 'Movimento della barra', 'Price action']),
          body: pick([
            `Variazione ${f.pct(change)}: open ${q(s.price.open)}, high ${q(s.price.high)}, low ${q(s.price.low)}, close ${px}. Range pari a ${f.n1(atrTimes)} volte l'ATR (${q(s.volatility.atr)}, ${f.abs(s.volatility.atrPct)} del prezzo).`,
            `Barra ${up ? 'rialzista' : 'ribassista'} ${f.pct(change)}, chiusura al ${f.int(closePos)}% del range ${p.of}. Variazione a ${f.int(20)} barre ${f.pct(s.price.change20BarsPct)}; ATR ${q(s.volatility.atr)}.`
          ])
        }
      };
    }
  },
  {
    key: 'ath_gap',
    glossary: ['Drawdown'],
    salience: ({ s, ath, ref }) => {
      const gap = Math.abs((ref / ath - 1) * 100);
      return gap < 8 ? 0.92 : Math.min(0.62, 0.3 + gap / 100);
    },
    build({ s, f, p, q, pick, px, ath, ref, note }) {
      const gap = (ref / ath - 1) * 100;
      const needed = (ath / ref - 1) * 100;
      const near = Math.abs(gap) < 8;
      return {
        title: near
          ? [`Bitcoin a ${f.abs(gap)} dalla chiusura più alta della serie`, `Vicino ai massimi: la zona che conta davvero`]
          : [`Ancora ${f.abs(gap)} sotto il massimo: quanta strada resta`, `Il massimo di chiusura dista ${f.abs(gap)}: lo sguardo lungo ${p.of}`, `Dopo ${p.the}, il prezzo resta ${f.abs(gap)} sotto i massimi`],
        lead: pick([
          `Il prezzo è ${f.abs(gap)} sotto la chiusura più alta della serie.`,
          `La chiusura più alta della serie dista ${f.abs(gap)} dal prezzo attuale.`
        ]),
        beginner: {
          title: pick(['La distanza dal massimo', 'Quanto manca al record', 'Il confronto con i massimi']),
          body: pick([
            `La chiusura più alta della serie è ${q(ath)}. Oggi Bitcoin è ${f.abs(gap)} sotto quel livello: per tornarci servirebbe un rialzo di circa ${f.abs(needed)}. La distanza dal massimo è un modo semplice per misurare quanto è stato profondo il ritracciamento, non una previsione.${note}`,
            `Chi guarda solo la candela ${p.adj} perde di vista il quadro: il record di chiusura è ${q(ath)} e il prezzo ne è ${f.abs(gap)} sotto. Avvicinarsi ai massimi o allontanarsene fa parte del percorso di un bene molto volatile.${note}`
          ])
        },
        pro: {
          title: pick(['Drawdown dal massimo', 'Distanza dall\'ATH di chiusura']),
          body: `Massimo di chiusura ${q(ath)}: drawdown ${f.pct(gap)}; per rivederlo servirebbe ${f.pct(needed)}.${s.cycle ? ` Prezzo/200WMA ${f.n2(s.cycle.priceTo200wMA)}, Mayer Multiple ${f.n2(s.cycle.mayerMultiple)}.` : ''}${note}`
        }
      };
    }
  },
  {
    key: 'resistance_near',
    glossary: ['Supporto e resistenza'],
    salience: ({ resDist }) => resDist <= 5 ? 1 - resDist / 5.5 : 0,
    build({ s, f, p, q, pick, px, resistance, resDist }) {
      const r = s.structure.resistances[0];
      const next = s.structure.resistances[1];
      const nextDist = next ? (next.price / s.price.last - 1) * 100 : null;
      return {
        title: [`Resistenza a ${f.abs(resDist)}: Bitcoin davanti al primo ostacolo`, `A un passo da ${q(resistance)}: la resistenza che decide il tono`, `Il prezzo bussa alla resistenza di ${q(resistance)}`],
        lead: pick([`Il prezzo è a ${f.abs(resDist)} dalla prima resistenza.`, `La prima resistenza, ${q(resistance)}, è molto vicina al prezzo.`]),
        beginner: {
          title: pick(['Il primo ostacolo', 'Una resistenza vicina', 'Il test che arriva']),
          body: pick([
            `Sopra il prezzo di ${px} c'è una resistenza a ${q(resistance)}, a ${f.abs(resDist)} di distanza: una zona dove in passato il prezzo ha incontrato venditori (${f.int(r.touches)} contatti, l'ultimo il ${f.date(r.lastTouch)}). Una chiusura ${p.adj} sopra quel livello cambierebbe il quadro; un rifiuto lo lascerebbe come ostacolo. Entrambi gli esiti restano possibili.`,
            `Quando una resistenza è così vicina diventa un test: ${q(resistance)} è stata toccata ${f.int(r.touches)} volte, l'ultima il ${f.date(r.lastTouch)}. Conta come chiude la candela ${p.adj}, non un singolo tocco.`
          ])
        },
        pro: {
          title: pick(['Resistenza prossima', 'R1 e livelli superiori']),
          body: `R1 ${q(resistance)} (${f.pct(resDist)}, ${f.int(r.touches)} tocchi, ultimo ${f.date(r.lastTouch)}), forza ${f.n1(r.strength)}.${next ? ` R2 ${q(next.price)} a ${f.pct(nextDist)}.` : ''}`
        }
      };
    }
  },
  {
    key: 'support_near',
    glossary: ['Supporto e resistenza'],
    salience: ({ supDist }) => supDist <= 5 ? 1 - supDist / 5.5 : 0,
    build({ s, f, p, q, pick, px, support, supDist }) {
      const r = s.structure.supports[0];
      const next = s.structure.supports[1];
      const nextDist = next ? (1 - next.price / s.price.last) * 100 : null;
      return {
        title: [`Supporto a ${f.abs(supDist)}: la rete di sicurezza è vicina`, `${q(support)}: il livello che Bitcoin non vuole perdere`, `Il prezzo si appoggia al supporto di ${q(support)}`],
        lead: pick([`Il prezzo è a ${f.abs(supDist)} dal supporto più vicino.`, `Il supporto più vicino, ${q(support)}, è a un passo.`]),
        beginner: {
          title: pick(['Il supporto sotto i piedi', 'Una rete di sicurezza vicina', 'Il livello da difendere']),
          body: pick([
            `Sotto il prezzo di ${px} c'è un supporto a ${q(support)}, a ${f.abs(supDist)} di distanza: una zona dove in passato il prezzo ha trovato compratori (${f.int(r.touches)} contatti, l'ultimo il ${f.date(r.lastTouch)}). Perderlo con una chiusura ${p.adj} indebolirebbe la lettura; tenerlo la lascerebbe intatta.`,
            `${q(support)} è stato toccato ${f.int(r.touches)} volte, l'ultima il ${f.date(r.lastTouch)}. Essendo a ${f.abs(supDist)} dal prezzo, è il livello più vicino da osservare: un supporto può cedere, quindi conta la chiusura.`
          ])
        },
        pro: {
          title: pick(['Supporto prossimo', 'S1 e livelli inferiori']),
          body: `S1 ${q(support)} (${f.pct(-supDist)}, ${f.int(r.touches)} tocchi, ultimo ${f.date(r.lastTouch)}), forza ${f.n1(r.strength)}.${next ? ` S2 ${q(next.price)} a ${f.pct(-nextDist)}.` : ''}`
        }
      };
    }
  },
  {
    key: 'ema_alignment',
    glossary: ['Media mobile'],
    salience: ({ s }) => {
      const { ema20, ema50 } = s.trend;
      if (!Number.isFinite(ema20) || !Number.isFinite(ema50)) return 0;
      const cross = s.trend.lastEma20_50Cross;
      if (cross && cross.barsAgo <= 6) return 0.9;
      const a = s.price.last >= ema20, b = ema20 >= ema50;
      return a !== b ? 0.7 : 0.42;
    },
    build({ s, f, p, q, pick, px }) {
      const { ema20, ema50, adx, plusDI, minusDI, adxRegime } = s.trend;
      const a = s.price.last >= ema20, b = ema20 >= ema50;
      const cross = s.trend.lastEma20_50Cross;
      const aligned = a === b;
      const caseKey = a && b ? 'bull' : !a && !b ? 'bear' : a ? 'recovery' : 'pullback';
      const copy = {
        bull: {
          titles: [`Medie allineate al rialzo: una struttura pulita`, `Prezzo, media breve e media lunga in ordine`],
          lead: 'Prezzo e medie sono allineati al rialzo.',
          explain: 'Quando prezzo, media breve e media lunga sono in questo ordine, il trend è coerente: non vuol dire che continui, solo che oggi non ci sono segnali contrastanti.'
        },
        bear: {
          titles: [`Medie allineate al ribasso: la struttura resta debole`, `Prezzo sotto entrambe le medie: il trend non ha ancora svoltato`],
          lead: 'Prezzo e medie sono allineati al ribasso.',
          explain: 'Quando il prezzo resta sotto entrambe le medie la struttura è debole: un rimbalzo può esserci, ma la direzione generale non è ancora cambiata.'
        },
        recovery: {
          titles: [`Il prezzo risale, la media breve ancora no`, `Recupero in corso, ma le medie non sono ancora allineate`, `Il rimbalzo non ha ancora cancellato la fase precedente`],
          lead: 'Il prezzo è sopra la media breve, ma la media breve è ancora sotto quella lunga.',
          explain: 'Il recupero recente non ha ancora cancellato le tracce della fase precedente: la media breve segue il prezzo con ritardo, ed è ancora sotto la media lunga.'
        },
        pullback: {
          titles: [`Sotto la media breve: la correzione mette alla prova il trend`, `Il prezzo perde la media a breve, ma tiene la lunga`],
          lead: 'Il prezzo è sotto la media breve, mentre la media breve resta sopra quella lunga.',
          explain: 'La tendenza di fondo resta rialzista nelle medie, ma il prezzo si è staccato dalla media breve: è il tipo di fase in cui si capisce se la correzione è una pausa o qualcosa di più.'
        }
      }[caseKey];
      const crossText = cross ? ` L'ultimo incrocio tra le due medie è stato ${cross.dir === 'down' ? 'al ribasso' : 'al rialzo'}, ${f.int(cross.barsAgo)} ${p.pl} fa.` : '';
      const crossPro = cross ? `ultimo cross 20/50 ${cross.dir === 'down' ? 'ribassista' : 'rialzista'} ${f.int(cross.barsAgo)} barre fa; ` : '';
      return {
        title: copy.titles,
        lead: copy.lead,
        beginner: {
          title: pick(['Le medie mobili', 'La direzione di fondo', 'Cosa dicono le medie']),
          body: `La media delle ultime ${f.int(20)} ${p.pl} è a ${q(ema20)} e quella delle ultime ${f.int(50)} a ${q(ema50)}. Il prezzo (${px}) è ${where(s.price.last, ema20)} la prima e ${where(s.price.last, ema50)} la seconda. ${copy.explain}${crossText}`
        },
        pro: {
          title: pick(['Trend e medie', 'Struttura del trend']),
          body: `Prezzo ${where(s.price.last, ema20)} EMA20 (${q(ema20)}) e ${where(s.price.last, ema50)} EMA50 (${q(ema50)}); ${crossPro}ADX ${f.n1(adx)} (${adxRegime}), +DI ${f.n1(plusDI)} / −DI ${f.n1(minusDI)}.${aligned ? '' : ' Allineamento incompleto tra prezzo e medie.'}`
        }
      };
    }
  },
  {
    key: 'rsi',
    glossary: ['RSI', 'MACD'],
    salience: ({ s }) => Math.min(0.95, Math.abs(s.momentum.rsi - 50) / 22),
    build({ s, f, p, pick }) {
      const { rsi, rsiPrev, macd, macdSignal, macdHist, macdHistSlope, stochK, stochD } = s.momentum;
      const zone = rsi >= 70 ? 'in una zona di forza elevata, dove il movimento è stato già molto intenso' : rsi <= 30 ? 'in una zona di debolezza elevata, dove il movimento è stato già molto intenso' : rsi >= 55 ? 'sopra la metà della scala, quindi con una spinta positiva ma non estrema' : rsi <= 45 ? 'sotto la metà della scala, quindi con una spinta debole ma non estrema' : 'a metà della scala, senza una direzione netta';
      const mood = rsi >= 70 ? 'forza elevata' : rsi <= 30 ? 'debolezza elevata' : rsi >= 55 ? 'spinta positiva' : rsi <= 45 ? 'spinta debole' : 'equilibrio';
      return {
        title: rsi >= 68
          ? [`RSI a ${f.n1(rsi)}: la forza c'è, ma è territorio da maneggiare con cautela`, `Momentum in primo piano: RSI a ${f.n1(rsi)}`]
          : rsi <= 32
            ? [`RSI a ${f.n1(rsi)}: debolezza marcata`, `Il momentum è ai minimi: RSI a ${f.n1(rsi)}`]
            : rsi >= 55
              ? [`Il momentum migliora: RSI a ${f.n1(rsi)}`, `RSI a ${f.n1(rsi)}: la spinta torna positiva`]
              : rsi <= 45
                ? [`Il momentum resta fiacco: RSI a ${f.n1(rsi)}`, `RSI a ${f.n1(rsi)}: poca energia nel movimento`]
                : [`RSI a ${f.n1(rsi)}: il momentum non dà un verdetto netto`, `Equilibrio sul momentum: RSI a ${f.n1(rsi)}`],
        lead: `Il momentum mostra ${mood}, con l'RSI a ${f.n1(rsi)}.`,
        beginner: {
          title: pick(['La forza del movimento', 'Quanto è decisa la spinta', 'Il ritmo del prezzo']),
          body: `L'RSI misura quanto è stato veloce e deciso l'ultimo movimento, su una scala da zero a cento. Ora è a ${f.n1(rsi)} (${p.prev}: ${f.n1(rsiPrev)}), ${zone}. Il MACD, che confronta due medie veloci, è ${macdHist >= 0 ? 'positivo' : 'negativo'} e la sua spinta recente è ${macdHistSlope}. Nessun indicatore prevede da solo la prossima candela.`
        },
        pro: {
          title: pick(['Momentum', 'RSI, MACD e stocastico']),
          body: `RSI ${f.n1(rsi)} (precedente ${f.n1(rsiPrev)}); stocastico %K ${f.n1(stochK)} / %D ${f.n1(stochD)}. MACD ${f.int(macd)} sul segnale ${f.int(macdSignal)}, istogramma ${f.int(macdHist)} (${macdHistSlope}).`
        }
      };
    }
  },
  {
    key: 'volume',
    glossary: ['Volume'],
    salience: ({ s }) => {
      const v = s.volume.vsSma20;
      if (!Number.isFinite(v)) return 0;
      return v >= 1.4 || v <= 0.6 ? 0.78 : 0.15;
    },
    build({ s, f, p, q, pick, px }) {
      const v = s.volume.vsSma20;
      const high = v >= 1;
      return {
        title: v >= 1.4
          ? [`Volumi in forte aumento: ${f.times(v)} la media`, `Più scambi del solito: il volume sale a ${f.times(v)} la media`]
          : v <= 0.6
            ? [`Volumi in calo: ${f.times(v)} la media`, `Pochi scambi dietro il movimento: volume a ${f.times(v)} la media`]
            : [`Volumi ${high ? 'appena sopra' : 'appena sotto'} la media`, `Il volume non cambia il quadro: ${f.times(v)} la media`],
        lead: `Il volume è ${f.times(v)} la media delle ultime ${f.int(20)} barre.`,
        beginner: {
          title: pick(['Quanta gente ha partecipato', 'Il volume degli scambi', 'La partecipazione']),
          body: `Nel periodo sono state scambiate ${f.times(v)} le quantità medie delle ultime ${f.int(20)} ${p.pl}. ${high ? 'Un movimento accompagnato da molti scambi è in genere più solido.' : 'Un movimento con pochi scambi è meno solido, perché poche operazioni possono spostare il prezzo.'} L'OBV, che somma i volumi in base alla direzione del prezzo, è ${s.volume.obvAboveEma ? 'sopra' : 'sotto'} la sua media.`
        },
        pro: {
          title: pick(['Volumi e OBV', 'Partecipazione']),
          body: `Volume ${f.n2(v)}× la SMA${f.int(20)}. OBV ${s.volume.obvAboveEma ? 'sopra' : 'sotto'} EMA${f.int(20)}.${Number.isFinite(s.volume.anchoredVwap) ? ` VWAP ancorato (dal ${f.date(s.volume.vwapAnchor)}) a ${q(s.volume.anchoredVwap)}, prezzo ${where(s.price.last, s.volume.anchoredVwap)}.` : ''}`
        }
      };
    }
  },
  {
    key: 'volatility',
    glossary: ['Bande di Bollinger'],
    salience: ({ s }) => {
      const w = s.volatility.bbWidthPercentile;
      if (s.volatility.squeeze || w <= 15) return 0.82;
      return w >= 85 ? 0.7 : 0.12;
    },
    build({ s, f, p, q, pick }) {
      const v = s.volatility;
      const low = v.squeeze || v.bbWidthPercentile <= 15;
      const high = v.bbWidthPercentile >= 85;
      return {
        title: low
          ? [`Bande di Bollinger strette: la volatilità si comprime`, `Calma apparente: le bande si restringono`]
          : high
            ? [`Volatilità alta: le bande si allargano`, `Un mercato che si muove molto: bande ai massimi della loro storia recente`]
            : [`Volatilità nella norma: ATR al ${f.abs(v.atrPct)} del prezzo`, `Né calma né tempesta: la volatilità ${p.of}`],
        lead: low ? 'La volatilità si è compressa.' : high ? 'La volatilità è tra le più alte della storia recente.' : `L'oscillazione media ${p.of} è il ${f.abs(v.atrPct)} del prezzo.`,
        beginner: {
          title: pick(['Quanto oscilla il prezzo', 'Calma o tempesta?', 'La volatilità']),
          body: `Le Bande di Bollinger disegnano un canale attorno al prezzo: più è stretto, più il mercato è stato calmo. La larghezza attuale è al ${f.int(v.bbWidthPercentile)}° percentile della sua storia recente, e l'oscillazione media ${p.of} (ATR) è circa il ${f.abs(v.atrPct)} del prezzo. ${low ? 'La compressione non dice in quale direzione uscirà il prezzo.' : 'Periodi di calma e di movimento si alternano: la volatilità alta vale nei due sensi.'}`
        },
        pro: {
          title: pick(['Volatilità', 'Bollinger e ATR']),
          body: `Larghezza BB ${f.n2(v.bbWidth)} (${f.int(v.bbWidthPercentile)}° percentile), %B ${f.n2(v.bbPctB)}, bande ${q(v.bbLower)}–${q(v.bbUpper)}. ATR ${q(v.atr)} (${f.abs(v.atrPct)}). Squeeze: ${v.squeeze ? 'sì' : 'no'}.`
        }
      };
    }
  },
  {
    key: 'divergence',
    glossary: ['Divergenza', 'RSI'],
    salience: ({ s }) => (s.momentum.divergences || []).some(d => d.barsAgo <= 8) ? 0.78 : 0,
    build({ s, f, p, q, pick }) {
      const d = s.momentum.divergences.filter(item => item.barsAgo <= 8).sort((a, b) => a.barsAgo - b.barsAgo)[0];
      const bull = d.type === 'bullish';
      return {
        title: bull
          ? [`Divergenza rialzista sull'RSI: i minimi dicono cose diverse`, `Il prezzo scende, l'RSI no: segnale da verificare`]
          : [`Divergenza ribassista: il prezzo sale, l'RSI non segue`, `Massimi più alti, RSI più basso: un campanello da verificare`],
        lead: `Sull'RSI c'è una divergenza ${bull ? 'rialzista' : 'ribassista'} recente.`,
        beginner: {
          title: pick(['Prezzo e forza non vanno d\'accordo', 'Una divergenza da osservare']),
          body: `Il ${f.date(d.from.time)} il prezzo era a ${q(d.from.price)} con RSI ${f.n1(d.from.rsi)}; il ${f.date(d.to.time)} a ${q(d.to.price)} con RSI ${f.n1(d.to.rsi)}. Una divergenza ${bull ? 'rialzista' : 'ribassista'} indica che prezzo e forza del movimento non si sono mossi insieme: è un indizio da verificare con le chiusure successive, non un segnale operativo. È stata individuata ${f.int(d.barsAgo)} ${p.pl} fa.`
        },
        pro: {
          title: pick(['Divergenza RSI', 'Divergenza ' + (bull ? 'rialzista' : 'ribassista')]),
          body: `Divergenza ${bull ? 'rialzista' : 'ribassista'}: ${f.date(d.from.time)} ${q(d.from.price)} / RSI ${f.n1(d.from.rsi)} → ${f.date(d.to.time)} ${q(d.to.price)} / RSI ${f.n1(d.to.rsi)}, ${f.int(d.barsAgo)} barre fa. Da confermare con la struttura.`
        }
      };
    }
  },
  {
    key: 'cycle_value',
    glossary: ['Media a 200 settimane', 'Power law'],
    salience: ({ s }) => {
      const c = s.cycle;
      if (!c) return 0;
      return c.priceTo200wMA <= 1.15 || c.priceTo200wMA >= 2.5 ? 0.9 : 0.5;
    },
    build({ s, f, p, q, pick, px, note }) {
      const c = s.cycle;
      return {
        title: [`Il prezzo è ${f.n2(c.priceTo200wMA)} volte la media a ${f.int(200)} settimane`, `Power law: Bitcoin ${c.powerLaw.band}`, `La media di lungo periodo sale del ${f.abs(c.wma200GrowthMoMPct)} al mese`],
        lead: `Rispetto alla media di lungo periodo, il prezzo vale ${f.n2(c.priceTo200wMA)} volte la media a ${f.int(200)} settimane.`,
        beginner: {
          title: pick(['La media di quattro anni', 'Il confronto con il lungo periodo']),
          body: `La media delle ultime ${f.int(200)} settimane, una linea che riassume circa quattro anni di prezzi, è a ${q(c.wma200)} ed è cresciuta del ${f.abs(c.wma200GrowthMoMPct)} nell'ultimo mese; il prezzo è ${f.n2(c.priceTo200wMA)} volte quel valore. Un modello statistico di crescita nel lungo periodo (power law) colloca il prezzo ${c.powerLaw.band}, al ${f.n1(c.powerLaw.residualPercentile)}° percentile: è una descrizione, non una previsione.${note}`
        },
        pro: {
          title: pick(['Ciclo e valutazione', 'Metriche di ciclo']),
          body: `200WMA ${q(c.wma200)} (${f.pct(c.wma200GrowthMoMPct)} m/m), prezzo/200WMA ${f.n2(c.priceTo200wMA)}; Mayer Multiple ${f.n2(c.mayerMultiple)}. Power law: fair value ${q(c.powerLaw.fairValue)}, residuo al ${f.n1(c.powerLaw.residualPercentile)}° percentile (${c.powerLaw.band}).${note}`
        }
      };
    }
  },
  {
    key: 'fibonacci',
    glossary: ['Ritracciamento di Fibonacci'],
    salience: ({ s }) => {
      const near = nearestFib(s);
      return near && Math.abs(near.distancePct) <= 3 ? 0.66 : 0;
    },
    build({ s, f, p, q, pick }) {
      const fib = s.structure.fibonacci;
      const level = nearestFib(s);
      const ratio = `${f.flex(level.ratio * 100)}%`;
      return {
        title: [`Bitcoin sul ritracciamento di Fibonacci del ${ratio}`, `Il livello Fibonacci ${ratio} a ${q(level.price)}: una zona di riferimento`],
        lead: `Il prezzo è vicino al livello di Fibonacci ${ratio}.`,
        beginner: {
          title: pick(['Un livello di Fibonacci vicino', 'Il ritracciamento in corso']),
          body: `Il ritracciamento di Fibonacci misura quanto di un movimento precedente (da ${q(fib.swingFrom.price)} a ${q(fib.swingTo.price)}) è stato recuperato o ceduto. Il livello ${ratio} cade a ${q(level.price)}, a ${f.abs(level.distancePct)} dal prezzo. Sono riferimenti spesso osservati dagli operatori: possono attirare reazioni, ma non le garantiscono.`
        },
        pro: {
          title: pick(['Fibonacci', 'Livello di ritracciamento']),
          body: `Swing ${q(fib.swingFrom.price)} (${f.date(fib.swingFrom.time)}) → ${q(fib.swingTo.price)} (${f.date(fib.swingTo.time)}): ${ratio} a ${q(level.price)}, ${f.pct(level.distancePct)} dal prezzo.`
        }
      };
    }
  },
  {
    key: 'value_area',
    glossary: ['Profilo di volume'],
    salience: ({ s }) => s.volumeProfile?.anchored ? 0.4 : 0,
    build({ s, f, p, q, pick }) {
      const a = s.volumeProfile.anchored;
      const r = s.volumeProfile.recent;
      return {
        title: [`Profilo di volume: ${a.position}`, `Dove si è scambiato di più: il prezzo ${a.position}`],
        lead: `Nel profilo di volume il prezzo si trova ${a.position}.`,
        beginner: {
          title: pick(['Dove si è scambiato di più', 'Il profilo di volume']),
          body: `Il profilo di volume mostra a quali prezzi si è scambiato di più. Il punto di massima concentrazione (POC) è a ${q(a.poc)} e l'area di maggiore concentrazione va da ${q(a.val)} a ${q(a.vah)}. Il prezzo attuale è ${a.position}. Sono zone dove molti operatori hanno acquistato o venduto, quindi spesso fanno da riferimento.`
        },
        pro: {
          title: pick(['Profilo di volume', 'Value area e POC']),
          body: `VP ancorato (${f.raw(a.window)}): POC ${q(a.poc)}, VAL ${q(a.val)}, VAH ${q(a.vah)}; ${a.position}.${r ? ` Finestra recente (${f.raw(r.window)}): POC ${q(r.poc)}, VAL ${q(r.val)}, VAH ${q(r.vah)}.` : ''}`
        }
      };
    }
  },
  {
    key: 'trend_strength',
    glossary: ['ADX'],
    salience: ({ s }) => s.trend.adx <= 18 ? 0.58 : s.trend.adx >= 30 ? 0.62 : 0.3,
    build({ s, f, p, pick }) {
      const { adx, plusDI, minusDI, adxRegime } = s.trend;
      const weak = adx <= 18;
      return {
        title: weak
          ? [`ADX a ${f.n1(adx)}: poca direzione, molto rumore`, `Un mercato senza un vero trend: ADX a ${f.n1(adx)}`]
          : [`Trend ${adxRegime}: ADX a ${f.n1(adx)}`, `La direzione c'è: ADX a ${f.n1(adx)}`],
        lead: weak ? `L'ADX è a ${f.n1(adx)}: il trend è debole.` : `L'ADX è a ${f.n1(adx)}: il trend ha una direzione definita.`,
        beginner: {
          title: pick(['Quanto è forte il trend', 'Direzione o rumore?']),
          body: `L'ADX misura quanto è forte una tendenza, senza dire se sale o scende. Ora è a ${f.n1(adx)} (${adxRegime}). Gli indicatori direzionali sono ${f.n1(plusDI)} per i compratori e ${f.n1(minusDI)} per i venditori: ${plusDI >= minusDI ? 'in questo momento prevalgono i compratori' : 'in questo momento prevalgono i venditori'}.`
        },
        pro: {
          title: pick(['ADX e DI', 'Forza direzionale']),
          body: `ADX ${f.n1(adx)} (${adxRegime}); +DI ${f.n1(plusDI)} ${plusDI >= minusDI ? '>' : '<'} −DI ${f.n1(minusDI)}.`
        }
      };
    }
  }
];

export function nearestFib(s) {
  const levels = (s.structure.fibonacci?.levels || []).filter(l => l.ratio > 0 && l.ratio < 1);
  return levels.sort((a, b) => Math.abs(a.distancePct) - Math.abs(b.distancePct))[0] || null;
}

export const glossary = {
  'Candela': periodBar => `Riassume apertura, chiusura, massimo e minimo di una barra ${periodBar}.`,
  'Drawdown': () => 'La distanza tra il prezzo attuale e il massimo precedente: misura quanto è profondo un ritracciamento.',
  'Supporto e resistenza': () => 'Zone ricavate dalle reazioni passate del prezzo. Possono essere attraversate.',
  'Media mobile': () => 'Una linea che riassume i prezzi di un certo numero di barre. Descrive ciò che è già accaduto.',
  'RSI': () => 'Indicatore da zero a cento che misura la velocità dei movimenti recenti. Non indica un massimo o un minimo sicuro.',
  'MACD': () => 'Confronta due medie di velocità diversa per mostrare il ritmo del movimento.',
  'Volume': () => 'Misura quanto è stato scambiato. Un movimento con scambi alti è in genere più solido.',
  'Bande di Bollinger': () => 'Un canale attorno alla media: si stringe quando il mercato è calmo e si allarga quando si muove molto.',
  'Divergenza': () => 'Prezzo e RSI che si muovono in direzioni opposte. È un indizio, non un segnale.',
  'Media a 200 settimane': () => 'Una linea che riassume circa quattro anni di prezzi, usata come riferimento di lungo periodo.',
  'Power law': () => 'Un modello statistico della crescita di Bitcoin nel lungo periodo. Descrive, non prevede.',
  'Ritracciamento di Fibonacci': () => 'Livelli ricavati da un movimento precedente, spesso osservati come possibili zone di reazione.',
  'Profilo di volume': () => 'Mostra a quali prezzi si è scambiato di più, e quindi dove si concentrano gli interessi.',
  'ADX': () => 'Misura la forza di una tendenza, senza indicarne la direzione.',
  'Halving': () => 'Evento del protocollo che dimezza i nuovi bitcoin creati per ogni blocco. Rende l\'emissione sempre più scarsa.',
  'Riserva di valore': () => 'Un bene usato per conservare ricchezza nel tempo. Per Bitcoin è una lettura di lungo periodo, con forti oscillazioni lungo il percorso.'
};
