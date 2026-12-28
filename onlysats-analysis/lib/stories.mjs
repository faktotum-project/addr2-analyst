// Narrative angles. Each story reads one aspect of the report, says how notable it is (salience),
// and offers several genuinely distinct phrasings for beginner and pro readers. Numbers come only
// from ctx.s (the btc-ta summary) through ctx.f formatters; nothing predicts or explains price moves.
const where = (price, level) => price >= level ? 'sopra' : 'sotto';

export const stories = [
  {
    key: 'momentum_move',
    glossary: ['Candela'],
    salience: ({ s, p }) => Math.min(1, Math.abs(s.price.changePct) / p.bigMove) * 0.95,
    build({ s, f, p, q, pickFresh, px, up }) {
      const change = s.price.changePct;
      const size = Math.abs(change) < p.bigMove / 3 ? 'contenuto' : Math.abs(change) < p.bigMove ? 'marcato' : 'ampio';
      const move = f.abs(change);
      const spread = (s.price.high - s.price.low) / s.price.low * 100;
      const closePos = Math.round((s.price.last - s.price.low) / Math.max(1e-9, s.price.high - s.price.low) * 100);
      const atrTimes = (s.price.high - s.price.low) / s.volatility.atr;
      return {
        title: up
          ? [
              `Bitcoin sale del ${move} in ${p.a}, ma il quadro chiede conferme`,
              `Passo avanti del ${move}: cosa dicono i numeri ${p.of}`,
              `${p.Cap} chiude a ${f.pct(change)}: spinta in vista, decideranno i livelli`,
              `Chiusura positiva a ${px}: +${move} su ${p.a}`
            ]
          : [
              `Bitcoin cede il ${move} in ${p.a}: cosa resta in piedi`,
              `Passo indietro del ${move}: i numeri ${p.of} letti con calma`,
              `${p.Cap} chiude a ${f.pct(change)}: ora conta la tenuta dei supporti`,
              `Chiusura in calo a ${px}: −${move} su ${p.a}`
            ],
        lead: pickFresh('momentum_move:lead', [
          `${p.Cap} si è chiusa con un movimento ${size} ${up ? 'al rialzo' : 'al ribasso'}.`,
          `Il bilancio ${p.of} segna una variazione ${size === 'ampio' ? 'ampia' : size === 'marcato' ? 'marcata' : 'contenuta'} ${up ? 'verso l\'alto' : 'verso il basso'}.`,
          `Sulla candela appena conclusa il saldo è ${up ? 'positivo' : 'negativo'}, con uno spostamento ${size}.`
        ]),
        beginner: {
          title: pickFresh('momentum_move:bt', [
            'Il movimento ' + p.of,
            'Com\'è andata ' + p.in,
            'Il punto di partenza: la candela',
            'Cosa racconta la chiusura'
          ]),
          body: pickFresh('momentum_move:b', [
            `Rispetto a ${p.prev}, Bitcoin ha ${up ? 'guadagnato' : 'perso'} il ${move}, chiudendo a ${px}. È un movimento ${size}: ${up ? 'nel periodo ha pesato di più chi comprava' : 'nel periodo ha pesato di più chi vendeva'}, ma da solo non dice cosa accadrà dopo.`,
            `Nel corso ${p.of} il prezzo è partito da ${q(s.price.open)} e ha terminato a ${px}, toccando un massimo a ${q(s.price.high)} e un minimo a ${q(s.price.low)}. Tra i due estremi lo scarto è stato del ${f.abs(spread)}: la chiusura mostra dove si è fermato il movimento, senza anticipare la barra successiva.`,
            `Guardando la sola barra ${p.adj}, lo spazio tra minimo (${q(s.price.low)}) e massimo (${q(s.price.high)}) vale il ${f.abs(spread)}. Il prezzo ha chiuso al ${f.int(closePos)}% di quella fascia, a ${px}: un bilancio ${up ? 'in verde' : 'in rosso'} del ${move} che va letto assieme agli altri indicatori.`,
            `Partito da ${q(s.price.open)}, il prezzo si è mosso ${up ? 'verso l\'alto' : 'verso il basso'} fino a chiudere a ${px} (${f.pct(change)}). Uno spostamento ${size} descrive l'esito degli scambi appena conclusi, mentre le prossime chiusure diranno se avrà seguito.`
          ])
        },
        pro: {
          title: pickFresh('momentum_move:pt', ['Barra e range', 'Movimento della barra', 'Price action', 'Estensione e chiusura']),
          body: pickFresh('momentum_move:p', [
            `Variazione ${f.pct(change)}: open ${q(s.price.open)}, high ${q(s.price.high)}, low ${q(s.price.low)}, close ${px}. Range pari a ${f.n1(atrTimes)} volte l'ATR (${q(s.volatility.atr)}, ${f.abs(s.volatility.atrPct)} del prezzo).`,
            `Barra ${up ? 'rialzista' : 'ribassista'} ${f.pct(change)}, chiusura al ${f.int(closePos)}% del range ${p.of}. Variazione a ${f.int(20)} barre ${f.pct(s.price.change20BarsPct)}; ATR ${q(s.volatility.atr)}.`,
            `Escursione ${p.adj} del ${f.abs(spread)} (${q(s.price.low)}–${q(s.price.high)}), pari a ${f.n1(atrTimes)}× ATR. Close a ${px} (${f.pct(change)} sul periodo, ${f.pct(s.price.change20BarsPct)} su ${f.int(20)} barre).`
          ])
        }
      };
    }
  },
  {
    key: 'ath_gap',
    glossary: ['Drawdown'],
    salience: ({ ath, ref }) => {
      const gap = Math.abs((ref / ath - 1) * 100);
      return gap < 8 ? 0.92 : Math.min(0.62, 0.3 + gap / 100);
    },
    build({ s, f, p, q, pickFresh, ath, ref, note }) {
      const gap = (ref / ath - 1) * 100;
      const needed = (ath / ref - 1) * 100;
      const near = Math.abs(gap) < 8;
      return {
        title: near
          ? [
              `Bitcoin a ${f.abs(gap)} dalla chiusura più alta della serie`,
              `Vicino ai massimi: la zona osservata da vicino`,
              `A ${f.abs(gap)} dal record di chiusura`
            ]
          : [
              `Ancora ${f.abs(gap)} sotto il massimo: quanta strada resta`,
              `Il massimo di chiusura dista ${f.abs(gap)}: lo sguardo lungo ${p.of}`,
              `Dopo ${p.the}, il prezzo resta ${f.abs(gap)} sotto i massimi`,
              `Drawdown al ${f.abs(gap)}: dove si trova il prezzo rispetto al record`
            ],
        lead: pickFresh('ath_gap:lead', [
          `Il prezzo è ${f.abs(gap)} sotto la chiusura più alta della serie.`,
          `La chiusura più alta della serie dista ${f.abs(gap)} dal livello attuale.`,
          `Rispetto al picco di chiusura storico (${q(ath)}), lo scarto attuale è del ${f.abs(gap)}.`
        ]),
        beginner: {
          title: pickFresh('ath_gap:bt', [
            'La distanza dal massimo',
            'Quanto manca al record',
            'Il confronto con i massimi',
            'Dove siamo rispetto al picco'
          ]),
          body: pickFresh('ath_gap:b', [
            `La chiusura più alta della serie è ${q(ath)}. Oggi Bitcoin è ${f.abs(gap)} sotto quel livello: per tornarci servirebbe un rialzo di circa ${f.abs(needed)}. La distanza dal massimo misura quanto è stato profondo il ritracciamento, senza indicare tempi di recupero.${note}`,
            `Chi osserva la sola candela ${p.adj} rischia di perdere le proporzioni: il record di chiusura resta ${q(ath)} e il prezzo si trova ${f.abs(gap)} più in basso. Avvicinarsi ai massimi o allontanarsene fa parte del comportamento di un bene molto volatile.${note}`,
            `Per rivedere il record di chiusura di ${q(ath)} manca ancora un recupero di circa ${f.abs(needed)}, dato che lo scarto attuale è del ${f.abs(gap)}. Questo numero aiuta a capire in quale fase del percorso ci troviamo, senza fare previsioni.${note}`
          ])
        },
        pro: {
          title: pickFresh('ath_gap:pt', ['Drawdown dal massimo', 'Distanza dall\'ATH di chiusura', 'Posizione rispetto al picco']),
          body: pickFresh('ath_gap:p', [
            `Massimo di chiusura ${q(ath)}: drawdown ${f.pct(gap)}; per rivederlo servirebbe ${f.pct(needed)}.${s.cycle ? ` Prezzo/200WMA ${f.n2(s.cycle.priceTo200wMA)}, Mayer Multiple ${f.n2(s.cycle.mayerMultiple)}.` : ''}${note}`,
            `Scarto dall'ATH di chiusura (${q(ath)}) pari a ${f.pct(gap)}, recupero richiesto ${f.pct(needed)}.${s.cycle ? ` Rapporto con la 200WMA a ${f.n2(s.cycle.priceTo200wMA)}×; Mayer Multiple ${f.n2(s.cycle.mayerMultiple)}.` : ''}${note}`,
            `ATH close ${q(ath)}, drawdown corrente ${f.pct(gap)} (+${f.abs(needed)} per il rientro sui massimi).${s.cycle ? ` Valutazione di ciclo: ${f.n2(s.cycle.priceTo200wMA)}× 200WMA, Mayer ${f.n2(s.cycle.mayerMultiple)}.` : ''}${note}`
          ])
        }
      };
    }
  },
  {
    key: 'resistance_near',
    glossary: ['Supporto e resistenza'],
    salience: ({ resDist }) => resDist <= 5 ? 1 - resDist / 5.5 : 0,
    build({ s, f, p, q, pickFresh, px, resistance, resDist }) {
      const r = s.structure.resistances[0];
      const next = s.structure.resistances[1];
      const nextDist = next ? (next.price / s.price.last - 1) * 100 : null;
      return {
        title: [
          `Resistenza a ${f.abs(resDist)}: Bitcoin davanti al primo ostacolo`,
          `A un passo da ${q(resistance)}: la soglia che mette alla prova il rialzo`,
          `Il prezzo si avvicina alla resistenza di ${q(resistance)}`,
          `Soglia superiore vicina: ${q(resistance)} a ${f.abs(resDist)}`
        ],
        lead: pickFresh('resistance_near:lead', [
          `Il prezzo è a ${f.abs(resDist)} dalla prima resistenza.`,
          `La prima resistenza, ${q(resistance)}, si trova molto vicina alla chiusura.`,
          `Sopra il prezzo attuale resta poco margine prima dell'ostacolo a ${q(resistance)}.`
        ]),
        beginner: {
          title: pickFresh('resistance_near:bt', ['Il primo ostacolo', 'Una resistenza vicina', 'Il test superiore', 'La soglia sopra il prezzo']),
          body: pickFresh('resistance_near:b', [
            `Sopra il prezzo di ${px} c'è una resistenza a ${q(resistance)}, a ${f.abs(resDist)} di distanza: una zona dove in passato il prezzo ha incontrato venditori (${f.int(r.touches)} contatti, l'ultimo il ${f.date(r.lastTouch)}). Una chiusura ${p.adj} sopra quel livello cambierebbe il quadro; un rifiuto lo lascerebbe come ostacolo. Entrambi gli esiti restano possibili.`,
            `Quando una resistenza è così vicina diventa un test concreto: ${q(resistance)} è stata toccata ${f.int(r.touches)} volte, l'ultima il ${f.date(r.lastTouch)}. Conta come chiude la candela ${p.adj}, non un passaggio momentaneo.`,
            `Tra la chiusura a ${px} e la prima area di resistenza (${q(resistance)}) corre appena il ${f.abs(resDist)}. Quell'area ha già fermato il prezzo ${f.int(r.touches)} volte, la più recente il ${f.date(r.lastTouch)}: finché la barra non chiude oltre, l'ostacolo resta valido.`
          ])
        },
        pro: {
          title: pickFresh('resistance_near:pt', ['Resistenza prossima', 'R1 e livelli superiori', 'Test della prima resistenza']),
          body: pickFresh('resistance_near:p', [
            `R1 ${q(resistance)} (${f.pct(resDist)}, ${f.int(r.touches)} tocchi, ultimo ${f.date(r.lastTouch)}), forza ${f.n1(r.strength)}.${next ? ` R2 ${q(next.price)} a ${f.pct(nextDist)}.` : ''}`,
            `Prima resistenza ravvicinata a ${q(resistance)} (${f.pct(resDist)} dal close), testata ${f.int(r.touches)} volte fino al ${f.date(r.lastTouch)} (forza ${f.n1(r.strength)}).${next ? ` Livello successivo ${q(next.price)} (${f.pct(nextDist)}).` : ''}`,
            `Area di offerta R1 in ${q(resistance)} (+${f.abs(resDist)}), ${f.int(r.touches)} reazioni registrate, ultima il ${f.date(r.lastTouch)}, punteggio forza ${f.n1(r.strength)}.${next ? ` Sopra, R2 a ${q(next.price)} (${f.pct(nextDist)}).` : ''}`
          ])
        }
      };
    }
  },
  {
    key: 'support_near',
    glossary: ['Supporto e resistenza'],
    salience: ({ supDist }) => supDist <= 5 ? 1 - supDist / 5.5 : 0,
    build({ s, f, p, q, pickFresh, px, support, supDist }) {
      const r = s.structure.supports[0];
      const next = s.structure.supports[1];
      const nextDist = next ? (1 - next.price / s.price.last) * 100 : null;
      return {
        title: [
          `Supporto a ${f.abs(supDist)}: la rete di sicurezza è vicina`,
          `${q(support)}: il livello vicino da tenere d'occhio`,
          `Il prezzo si appoggia al supporto di ${q(support)}`,
          `Margine ridotto sul supporto: ${q(support)} a ${f.abs(supDist)}`
        ],
        lead: pickFresh('support_near:lead', [
          `Il prezzo è a ${f.abs(supDist)} dal supporto più vicino.`,
          `Il supporto più vicino, ${q(support)}, dista appena ${f.abs(supDist)}.`,
          `Sotto la chiusura c'è poco spazio prima dell'area di supporto a ${q(support)}.`
        ]),
        beginner: {
          title: pickFresh('support_near:bt', ['Il supporto sotto i piedi', 'Una rete di sicurezza vicina', 'Il livello inferiore', 'La tenuta da osservare']),
          body: pickFresh('support_near:b', [
            `Sotto il prezzo di ${px} c'è un supporto a ${q(support)}, a ${f.abs(supDist)} di distanza: una zona dove in passato il prezzo ha trovato compratori (${f.int(r.touches)} contatti, l'ultimo il ${f.date(r.lastTouch)}). Perderlo con una chiusura ${p.adj} indebolirebbe la lettura; tenerlo la lascerebbe intatta.`,
            `${q(support)} è stato toccato ${f.int(r.touches)} volte, l'ultima il ${f.date(r.lastTouch)}. Essendo a ${f.abs(supDist)} dal prezzo, è il livello più vicino da osservare: un supporto può cedere, quindi conta la chiusura ${p.adj}.`,
            `Il margine sotto ${px} è sottile: l'area di ${q(support)}, già messa alla prova ${f.int(r.touches)} volte (ultima il ${f.date(r.lastTouch)}), dista solo ${f.abs(supDist)}. È la zona che oggi aiuta a capire se la struttura regge o si indebolisce.`
          ])
        },
        pro: {
          title: pickFresh('support_near:pt', ['Supporto prossimo', 'S1 e livelli inferiori', 'Test del primo supporto']),
          body: pickFresh('support_near:p', [
            `S1 ${q(support)} (${f.pct(-supDist)}, ${f.int(r.touches)} tocchi, ultimo ${f.date(r.lastTouch)}), forza ${f.n1(r.strength)}.${next ? ` S2 ${q(next.price)} a ${f.pct(-nextDist)}.` : ''}`,
            `Primo supporto ravvicinato a ${q(support)} (${f.pct(-supDist)} dal close), ${f.int(r.touches)} contatti fino al ${f.date(r.lastTouch)}, forza ${f.n1(r.strength)}.${next ? ` Fascia successiva S2 a ${q(next.price)} (${f.pct(-nextDist)}).` : ''}`,
            `Area di domanda S1 a ${q(support)} (${f.pct(-supDist)}), testata ${f.int(r.touches)} volte, ultimo test ${f.date(r.lastTouch)} (forza ${f.n1(r.strength)}).${next ? ` Sotto, S2 in area ${q(next.price)} (${f.pct(-nextDist)}).` : ''}`
          ])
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
    build({ s, f, p, q, pickFresh, px }) {
      const { ema20, ema50, adx, plusDI, minusDI, adxRegime } = s.trend;
      const a = s.price.last >= ema20, b = ema20 >= ema50;
      const cross = s.trend.lastEma20_50Cross;
      const aligned = a === b;
      const caseKey = a && b ? 'bull' : !a && !b ? 'bear' : a ? 'recovery' : 'pullback';
      const copy = {
        bull: {
          titles: [
            `Medie allineate al rialzo: struttura ordinata`,
            `Prezzo, media breve e media lunga in fila`,
            `Sopra entrambe le medie: trend coerente ${p.in}`
          ],
          leads: [
            'Prezzo e medie sono allineati al rialzo.',
            'Il prezzo si mantiene sopra sia la media breve sia quella lunga.',
            'L\'ordine tra prezzo e medie mobili resta orientato verso l\'alto.'
          ],
          explain: 'Quando prezzo, media breve e media lunga sono in questo ordine, il trend è coerente: non vuol dire che continui, ma al momento non ci sono contrasti tra breve e medio periodo.'
        },
        bear: {
          titles: [
            `Medie allineate al ribasso: struttura ancora debole`,
            `Prezzo sotto entrambe le medie: il trend non ha svoltato`,
            `Sotto media breve e lunga: quadro di fondo appesantito`
          ],
          leads: [
            'Prezzo e medie sono allineati al ribasso.',
            'Il prezzo resta sotto sia la media a breve sia quella più lenta.',
            'Le medie mobili descrivono ancora una struttura orientata al ribasso.'
          ],
          explain: 'Quando il prezzo resta sotto entrambe le medie la struttura è debole: un rimbalzo è sempre possibile, ma la direzione generale non è ancora cambiata.'
        },
        recovery: {
          titles: [
            `Il prezzo risale, la media breve ancora no`,
            `Recupero in corso, ma le medie restano disallineate`,
            `Il rimbalzo non ha ancora riallineato le medie`,
            `Sopra la media breve, ma la lunga resta più in alto`
          ],
          leads: [
            'Il prezzo è sopra la media breve, ma la media breve è ancora sotto quella lunga.',
            'La chiusura ha superato la media breve, mentre le due medie restano ancora invertite.',
            'Si vede un recupero sul prezzo, ma le medie mobili non hanno ancora completato il riallineamento.'
          ],
          explain: 'Il recupero recente non ha ancora cancellato le tracce della fase precedente: la media breve segue il prezzo con ritardo ed è ancora sotto la media lunga.'
        },
        pullback: {
          titles: [
            `Sotto la media breve: la pausa mette alla prova il trend`,
            `Il prezzo perde la media a breve, ma tiene quella lunga`,
            `Correzione sotto la media veloce dentro un trend più ampio`
          ],
          leads: [
            'Il prezzo è sotto la media breve, mentre la media breve resta sopra quella lunga.',
            'La chiusura scivola sotto la media a breve, senza però invertire il quadro di fondo.',
            'Le medie restano impostate al rialzo, ma il prezzo ha perso il contatto con quella più veloce.'
          ],
          explain: 'La tendenza di fondo resta rialzista nelle medie, ma il prezzo si è staccato dalla media breve: fasi così aiutano a capire se si tratta di una pausa o di un cambio più ampio.'
        }
      }[caseKey];
      const crossText = cross ? ` L'ultimo incrocio tra le due medie è stato ${cross.dir === 'down' ? 'al ribasso' : 'al rialzo'}, ${f.int(cross.barsAgo)} ${p.pl} fa.` : '';
      const crossPro = cross ? `ultimo cross 20/50 ${cross.dir === 'down' ? 'ribassista' : 'rialzista'} ${f.int(cross.barsAgo)} barre fa; ` : '';
      const w20 = where(s.price.last, ema20);
      const w50 = where(s.price.last, ema50);
      return {
        title: copy.titles,
        lead: pickFresh(`ema_alignment:${caseKey}:lead`, copy.leads),
        beginner: {
          title: pickFresh('ema_alignment:bt', ['Le medie mobili', 'La direzione di fondo', 'Cosa dicono le medie', 'L\'ordine delle medie']),
          body: pickFresh('ema_alignment:b', [
            `La media delle ultime ${f.int(20)} ${p.pl} è a ${q(ema20)} e quella delle ultime ${f.int(50)} a ${q(ema50)}. Il prezzo (${px}) è ${w20} la prima e ${w50} la seconda. ${copy.explain}${crossText}`,
            `Confrontando la chiusura (${px}) con le due medie principali, il prezzo si trova ${w20} la media a ${f.int(20)} ${p.pl} (${q(ema20)}) e ${w50} quella a ${f.int(50)} (${q(ema50)}). ${copy.explain}${crossText}`,
            `Le medie mobili servono a filtrare il rumore delle singole barre. Oggi quella breve passa per ${q(ema20)}, quella più lenta per ${q(ema50)}, e Bitcoin a ${px} resta ${w20} la breve e ${w50} la lunga. ${copy.explain}${crossText}`
          ])
        },
        pro: {
          title: pickFresh('ema_alignment:pt', ['Trend e medie', 'Struttura del trend', 'EMA 20/50 e ADX']),
          body: pickFresh('ema_alignment:p', [
            `Prezzo ${w20} EMA20 (${q(ema20)}) e ${w50} EMA50 (${q(ema50)}); ${crossPro}ADX ${f.n1(adx)} (${adxRegime}), +DI ${f.n1(plusDI)} / −DI ${f.n1(minusDI)}.${aligned ? '' : ' Allineamento incompleto tra prezzo e medie.'}`,
            `Struttura EMA: close ${w20} EMA20 a ${q(ema20)}, ${w50} EMA50 a ${q(ema50)} (${aligned ? 'allineamento coerente' : 'allineamento parziale'}). ${crossPro}Regime ADX ${f.n1(adx)} (${adxRegime}), +DI ${f.n1(plusDI)} contro −DI ${f.n1(minusDI)}.`,
            `EMA20 ${q(ema20)} (${w20} il close), EMA50 ${q(ema50)} (${w50} il close); ${crossPro}forza direzionale ADX ${f.n1(adx)} (${adxRegime}) con +DI ${f.n1(plusDI)} e −DI ${f.n1(minusDI)}.`
          ])
        }
      };
    }
  },
  {
    key: 'rsi',
    glossary: ['RSI', 'MACD'],
    salience: ({ s }) => Math.min(0.95, Math.abs(s.momentum.rsi - 50) / 22),
    build({ s, f, p, pickFresh }) {
      const { rsi, rsiPrev, macd, macdSignal, macdHist, macdHistSlope, stochK, stochD } = s.momentum;
      const zone = rsi >= 70
        ? 'in una zona di forza elevata, dove il movimento è stato già molto intenso'
        : rsi <= 30
          ? 'in una zona di debolezza elevata, dove il movimento è stato già molto intenso'
          : rsi >= 55
            ? 'sopra la metà della scala, con una spinta positiva ma non estrema'
            : rsi <= 45
              ? 'sotto la metà della scala, con una spinta debole ma non estrema'
              : 'a metà della scala, senza una direzione netta';
      const mood = rsi >= 70 ? 'forza elevata' : rsi <= 30 ? 'debolezza elevata' : rsi >= 55 ? 'spinta positiva' : rsi <= 45 ? 'spinta debole' : 'equilibrio';
      const macdDir = macdHist >= 0 ? 'positivo' : 'negativo';
      return {
        title: rsi >= 68
          ? [
              `RSI a ${f.n1(rsi)}: spinta alta, zona da leggere con misura`,
              `Momentum in primo piano: RSI a ${f.n1(rsi)}`,
              `Pressione rialzista elevata: l'RSI tocca ${f.n1(rsi)}`
            ]
          : rsi <= 32
            ? [
                `RSI a ${f.n1(rsi)}: debolezza marcata sul momentum`,
                `Momentum scarico: RSI a ${f.n1(rsi)}`,
                `Pressione al ribasso: l'RSI scende a ${f.n1(rsi)}`
              ]
            : rsi >= 55
              ? [
                  `Il momentum migliora: RSI a ${f.n1(rsi)}`,
                  `RSI a ${f.n1(rsi)}: la spinta resta positiva`,
                  `Ritmo costruttivo sul grafico: RSI a ${f.n1(rsi)}`
                ]
              : rsi <= 45
                ? [
                    `Il momentum resta fiacco: RSI a ${f.n1(rsi)}`,
                    `RSI a ${f.n1(rsi)}: poca energia nel movimento`,
                    `Spinta contenuta: l'RSI resta a ${f.n1(rsi)}`
                  ]
                : [
                    `RSI a ${f.n1(rsi)}: il momentum non dà un verdetto netto`,
                    `Equilibrio sul momentum: RSI a ${f.n1(rsi)}`,
                    `A metà scala: l'RSI chiude a ${f.n1(rsi)}`
                  ],
        lead: pickFresh('rsi:lead', [
          `Il momentum mostra ${mood}, con l'RSI a ${f.n1(rsi)}.`,
          `Sulla velocità del movimento prevale ${mood}: l'RSI segna ${f.n1(rsi)}.`,
          `Con l'RSI a ${f.n1(rsi)}, la spinta del periodo indica ${mood}.`
        ]),
        beginner: {
          title: pickFresh('rsi:bt', ['La forza del movimento', 'Quanto è decisa la spinta', 'Il ritmo del prezzo', 'Velocità ed energia della barra']),
          body: pickFresh('rsi:b', [
            `L'RSI misura quanto è stato veloce e deciso l'ultimo movimento, su una scala da zero a cento. Ora è a ${f.n1(rsi)} (${p.prev}: ${f.n1(rsiPrev)}), ${zone}. Il MACD, che confronta due medie veloci, è ${macdDir} e la sua spinta recente è ${macdHistSlope}. Nessun indicatore prevede da solo la prossima candela.`,
            `Passando da ${f.n1(rsiPrev)} a ${f.n1(rsi)}, l'RSI si colloca ${zone}. Anche il MACD aggiunge un tassello sul ritmo degli scambi: l'istogramma è ${macdDir} con andamento ${macdHistSlope}. Sono misure di ciò che è già successo, utili come bussola ma mai come previsione.`,
            `Per valutare la spinta dietro al prezzo guardiamo due strumenti: l'RSI, che oggi vale ${f.n1(rsi)} rispetto al ${f.n1(rsiPrev)} di ${p.prev} (${zone}), e il MACD, ora ${macdDir} e ${macdHistSlope}. Insieme descrivono l'energia del periodo senza garantire cosa arriverà dopo.`
          ])
        },
        pro: {
          title: pickFresh('rsi:pt', ['Momentum', 'RSI, MACD e stocastico', 'Oscillatori e ritmo']),
          body: pickFresh('rsi:p', [
            `RSI ${f.n1(rsi)} (precedente ${f.n1(rsiPrev)}); stocastico %K ${f.n1(stochK)} / %D ${f.n1(stochD)}. MACD ${f.int(macd)} sul segnale ${f.int(macdSignal)}, istogramma ${f.int(macdHist)} (${macdHistSlope}).`,
            `Quadro oscillatori: RSI da ${f.n1(rsiPrev)} a ${f.n1(rsi)}, stocastico %K ${f.n1(stochK)} contro %D ${f.n1(stochD)}. Istogramma MACD a ${f.int(macdHist)} (${macdHistSlope}), con linea a ${f.int(macd)} e segnale a ${f.int(macdSignal)}.`,
            `Spinta su ${f.int(14)} barre: RSI ${f.n1(rsi)} (vs ${f.n1(rsiPrev)}). MACD ${f.int(macd)} / signal ${f.int(macdSignal)}, hist ${f.int(macdHist)} (${macdHistSlope}); Stoch %K ${f.n1(stochK)} / %D ${f.n1(stochD)}.`
          ])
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
    build({ s, f, p, q, pickFresh }) {
      const v = s.volume.vsSma20;
      const high = v >= 1;
      const obvPos = s.volume.obvAboveEma ? 'sopra' : 'sotto';
      const vwapPro = Number.isFinite(s.volume.anchoredVwap)
        ? ` VWAP ancorato (dal ${f.date(s.volume.vwapAnchor)}) a ${q(s.volume.anchoredVwap)}, prezzo ${where(s.price.last, s.volume.anchoredVwap)}.`
        : '';
      return {
        title: v >= 1.4
          ? [
              `Volumi in forte aumento: ${f.times(v)} la media`,
              `Più scambi del solito: volume a ${f.times(v)} la media`,
              `Partecipazione alta ${p.in}: scambi a ${f.times(v)} la norma`
            ]
          : v <= 0.6
            ? [
                `Volumi in calo: ${f.times(v)} la media`,
                `Pochi scambi dietro il movimento: volume a ${f.times(v)} la media`,
                `Attività ridotta ${p.in}: volumi a ${f.times(v)} la media`
              ]
            : [
                `Volumi ${high ? 'appena sopra' : 'appena sotto'} la media`,
                `Il volume resta nella norma: ${f.times(v)} la media`,
                `Scambi ordinari ${p.in}: ${f.times(v)} la media recente`
              ],
        lead: pickFresh('volume:lead', [
          `Il volume è ${f.times(v)} la media delle ultime ${f.int(20)} barre.`,
          `Gli scambi del periodo valgono ${f.times(v)} la media recente.`,
          `La partecipazione sul mercato segna ${f.times(v)} la media delle ultime ${f.int(20)} ${p.pl}.`
        ]),
        beginner: {
          title: pickFresh('volume:bt', ['Quanta gente ha partecipato', 'Il volume degli scambi', 'La partecipazione', 'Il peso degli scambi']),
          body: pickFresh('volume:b', [
            `Nel periodo sono state scambiate ${f.times(v)} le quantità medie delle ultime ${f.int(20)} ${p.pl}. ${high ? 'Un movimento accompagnato da molti scambi è in genere più solido.' : 'Un movimento con pochi scambi è meno solido, perché poche operazioni possono spostare il prezzo.'} L'OBV, che somma i volumi in base alla direzione del prezzo, è ${obvPos} la sua media.`,
            `Il numero di bitcoin passati di mano è pari a ${f.times(v)} la media delle ultime ${f.int(20)} ${p.pl}. ${high ? 'Quando l\'attività cresce, il prezzo riflette il consenso di più partecipanti.' : 'Con volumi sotto la media, le oscillazioni hanno meno partecipazione alle spalle.'} Anche l'OBV si trova ${obvPos} la propria media recente.`,
            `Guardare il prezzo senza il volume lascia fuori metà del quadro: qui gli scambi sono stati ${f.times(v)} la media a ${f.int(20)} ${p.pl}, mentre l'indicatore OBV resta ${obvPos} la sua media. ${high ? 'C\'è stata quindi una partecipazione vivace.' : 'La partecipazione è rimasta quindi contenuta.'}`
          ])
        },
        pro: {
          title: pickFresh('volume:pt', ['Volumi e OBV', 'Partecipazione', 'Flussi di volume e VWAP']),
          body: pickFresh('volume:p', [
            `Volume ${f.n2(v)}× la SMA${f.int(20)}. OBV ${obvPos} EMA${f.int(20)}.${vwapPro}`,
            `Rapporto volume/SMA${f.int(20)} a ${f.n2(v)}×; linea OBV ${obvPos} la propria EMA${f.int(20)}.${vwapPro}`,
            `Attività scambi ${f.n2(v)}× rispetto alla media a ${f.int(20)} barre; OBV ${obvPos} EMA${f.int(20)}.${vwapPro}`
          ])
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
    build({ s, f, p, q, pickFresh }) {
      const v = s.volatility;
      const low = v.squeeze || v.bbWidthPercentile <= 15;
      const high = v.bbWidthPercentile >= 85;
      return {
        title: low
          ? [
              `Bande di Bollinger strette: la volatilità si comprime`,
              `Calma apparente: le bande si restringono`,
              `Escursioni ridotte: volatilità al ${f.int(v.bbWidthPercentile)}° percentile`
            ]
          : high
            ? [
                `Volatilità alta: le bande si allargano`,
                `Oscillazioni ampie: bande nella fascia alta recente`,
                `Mercato mosso: ATR al ${f.abs(v.atrPct)} del prezzo`
              ]
            : [
                `Volatilità nella norma: ATR al ${f.abs(v.atrPct)} del prezzo`,
                `Né calma né tempesta: la volatilità ${p.of}`,
                `Ampiezza media regolare: ATR al ${f.abs(v.atrPct)}`
              ],
        lead: pickFresh('volatility:lead', [
          low ? 'La volatilità si è compressa.' : high ? 'La volatilità è tra le più alte della storia recente.' : `L'oscillazione media ${p.of} è il ${f.abs(v.atrPct)} del prezzo.`,
          low ? `Le bande si stringono al ${f.int(v.bbWidthPercentile)}° percentile.` : high ? `Le oscillazioni si ampliano fino al ${f.int(v.bbWidthPercentile)}° percentile.` : `La volatilità resta intermedia, al ${f.int(v.bbWidthPercentile)}° percentile recente.`
        ]),
        beginner: {
          title: pickFresh('volatility:bt', ['Quanto oscilla il prezzo', 'Calma o tempesta?', 'La volatilità', 'L\'ampiezza delle oscillazioni']),
          body: pickFresh('volatility:b', [
            `Le Bande di Bollinger disegnano un canale attorno al prezzo: più è stretto, più il mercato è stato calmo. La larghezza attuale è al ${f.int(v.bbWidthPercentile)}° percentile della sua storia recente, e l'oscillazione media ${p.of} (ATR) è circa il ${f.abs(v.atrPct)} del prezzo. ${low ? 'La compressione non dice in quale direzione uscirà il prezzo.' : 'Periodi di calma e di movimento si alternano: la volatilità alta vale nei due sensi.'}`,
            `Quanto si muove in media Bitcoin in ${p.a}? L'indicatore ATR oggi segna il ${f.abs(v.atrPct)} del prezzo, mentre le Bande di Bollinger sono al ${f.int(v.bbWidthPercentile)}° percentile di ampiezza. ${low ? 'Quando il canale si restringe così tanto, prima o poi il respiro torna ad ampliarsi, ma senza indicare la direzione.' : 'Oscillazioni di questa misura ricordano che gli scarti possono essere rapidi sia verso l\'alto sia verso il basso.'}`,
            `L'ampiezza del canale di Bollinger si trova al ${f.int(v.bbWidthPercentile)}° percentile e l'oscillazione tipica ${p.of} vale il ${f.abs(v.atrPct)} (${q(v.atr)}). ${low ? 'Una fase così stretta fotografa calma recente, non anticipa se la prossima uscita sarà su o giù.' : 'La variabilità del prezzo resta un elemento strutturale da mettere in conto su questo timeframe.'}`
          ])
        },
        pro: {
          title: pickFresh('volatility:pt', ['Volatilità', 'Bollinger e ATR', 'Compressione ed escursione']),
          body: pickFresh('volatility:p', [
            `Larghezza BB ${f.n2(v.bbWidth)} (${f.int(v.bbWidthPercentile)}° percentile), %B ${f.n2(v.bbPctB)}, bande ${q(v.bbLower)}–${q(v.bbUpper)}. ATR ${q(v.atr)} (${f.abs(v.atrPct)}). Squeeze: ${v.squeeze ? 'sì' : 'no'}.`,
            `Bande di Bollinger tra ${q(v.bbLower)} e ${q(v.bbUpper)} (width ${f.n2(v.bbWidth)}, ${f.int(v.bbWidthPercentile)}° pct, %B ${f.n2(v.bbPctB)}). ATR a ${q(v.atr)}, pari al ${f.abs(v.atrPct)} del close; squeeze ${v.squeeze ? 'attivo' : 'assente'}.`,
            `Regime di volatilità: ATR ${f.abs(v.atrPct)} (${q(v.atr)}), BB width ${f.n2(v.bbWidth)} (${f.int(v.bbWidthPercentile)}° percentile, squeeze: ${v.squeeze ? 'sì' : 'no'}), canale ${q(v.bbLower)}–${q(v.bbUpper)}, %B ${f.n2(v.bbPctB)}.`
          ])
        }
      };
    }
  },
  {
    key: 'divergence',
    glossary: ['Divergenza', 'RSI'],
    salience: ({ s }) => (s.momentum.divergences || []).some(d => d.barsAgo <= 8) ? 0.78 : 0,
    build({ s, f, p, q, pickFresh }) {
      const d = s.momentum.divergences.filter(item => item.barsAgo <= 8).sort((a, b) => a.barsAgo - b.barsAgo)[0];
      const bull = d.type === 'bullish';
      return {
        title: bull
          ? [
              `Divergenza rialzista sull'RSI: i minimi dicono cose diverse`,
              `Il prezzo scende, l'RSI no: indizio da verificare`,
              `Segnale contrastante sui minimi: divergenza rialzista`
            ]
          : [
              `Divergenza ribassista: il prezzo sale, l'RSI non segue`,
              `Massimi più alti, RSI più basso: campanello da verificare`,
              `Prezzo e momentum si separano sui massimi`
            ],
        lead: pickFresh('divergence:lead', [
          `Sull'RSI c'è una divergenza ${bull ? 'rialzista' : 'ribassista'} recente.`,
          `Prezzo e RSI hanno disegnato una divergenza ${bull ? 'rialzista' : 'ribassista'} ${f.int(d.barsAgo)} ${p.pl} fa.`
        ]),
        beginner: {
          title: pickFresh('divergence:bt', ['Prezzo e forza non vanno d\'accordo', 'Una divergenza da osservare', 'Due segnali che divergono']),
          body: pickFresh('divergence:b', [
            `Il ${f.date(d.from.time)} il prezzo era a ${q(d.from.price)} con RSI ${f.n1(d.from.rsi)}; il ${f.date(d.to.time)} a ${q(d.to.price)} con RSI ${f.n1(d.to.rsi)}. Una divergenza ${bull ? 'rialzista' : 'ribassista'} indica che prezzo e forza del movimento non si sono mossi insieme: è un indizio da verificare con le chiusure successive, non un segnale operativo. È stata individuata ${f.int(d.barsAgo)} ${p.pl} fa.`,
            `Confrontando due punti vicini sul grafico (${f.date(d.from.time)} a ${q(d.from.price)} con RSI ${f.n1(d.from.rsi)}, e ${f.date(d.to.time)} a ${q(d.to.price)} con RSI ${f.n1(d.to.rsi)}), si nota una divergenza ${bull ? 'rialzista' : 'ribassista'} emersa ${f.int(d.barsAgo)} ${p.pl} fa. Mostra che la spinta non ha confermato il nuovo estremo del prezzo, ma resta solo un indizio.`,
            `A ${f.int(d.barsAgo)} ${p.pl} di distanza compare una divergenza ${bull ? 'rialzista' : 'ribassista'}: dal ${f.date(d.from.time)} (${q(d.from.price)}, RSI ${f.n1(d.from.rsi)}) al ${f.date(d.to.time)} (${q(d.to.price)}, RSI ${f.n1(d.to.rsi)}). Quando prezzo e indicatore prendono strade diverse conviene osservare se le candele seguenti confermano il cambio di passo.`
          ])
        },
        pro: {
          title: pickFresh('divergence:pt', ['Divergenza RSI', 'Divergenza ' + (bull ? 'rialzista' : 'ribassista'), 'Disallineamento prezzo/RSI']),
          body: pickFresh('divergence:p', [
            `Divergenza ${bull ? 'rialzista' : 'ribassista'}: ${f.date(d.from.time)} ${q(d.from.price)} / RSI ${f.n1(d.from.rsi)} → ${f.date(d.to.time)} ${q(d.to.price)} / RSI ${f.n1(d.to.rsi)}, ${f.int(d.barsAgo)} barre fa. Da confermare con la struttura.`,
            `Pivot RSI in divergenza ${bull ? 'rialzista' : 'ribassista'} (${f.int(d.barsAgo)} barre fa): da ${q(d.from.price)} (RSI ${f.n1(d.from.rsi)}, ${f.date(d.from.time)}) a ${q(d.to.price)} (RSI ${f.n1(d.to.rsi)}, ${f.date(d.to.time)}). Indizio privo di conferma senza rottura strutturale.`,
            `Segnalata ${f.int(d.barsAgo)} barre fa una divergenza ${bull ? 'rialzista' : 'ribassista'} tra ${f.date(d.from.time)} (${q(d.from.price)}, RSI ${f.n1(d.from.rsi)}) e ${f.date(d.to.time)} (${q(d.to.price)}, RSI ${f.n1(d.to.rsi)}).`
          ])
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
    build({ s, f, q, pickFresh, note }) {
      const c = s.cycle;
      return {
        title: [
          `Il prezzo è ${f.n2(c.priceTo200wMA)} volte la media a ${f.int(200)} settimane`,
          `Power law: Bitcoin ${c.powerLaw.band}`,
          `La media di lungo periodo sale del ${f.abs(c.wma200GrowthMoMPct)} al mese`,
          `Confronto sul ciclo: media a ${f.int(200)} settimane a ${q(c.wma200)}`
        ],
        lead: pickFresh('cycle_value:lead', [
          `Rispetto alla media di lungo periodo, il prezzo vale ${f.n2(c.priceTo200wMA)} volte la media a ${f.int(200)} settimane.`,
          `Sul ciclo pluriennale, la media a ${f.int(200)} settimane è a ${q(c.wma200)} e la power law colloca Bitcoin ${c.powerLaw.band}.`,
          `Allargando lo sguardo a quattro anni, il rapporto con la media a ${f.int(200)} settimane segna ${f.n2(c.priceTo200wMA)}.`
        ]),
        beginner: {
          title: pickFresh('cycle_value:bt', ['La media di quattro anni', 'Il confronto con il lungo periodo', 'Dove cade sul ciclo', 'Lo sguardo di lungo respiro']),
          body: pickFresh('cycle_value:b', [
            `La media delle ultime ${f.int(200)} settimane, una linea che riassume circa quattro anni di prezzi, è a ${q(c.wma200)} ed è cresciuta del ${f.abs(c.wma200GrowthMoMPct)} nell'ultimo mese; il prezzo è ${f.n2(c.priceTo200wMA)} volte quel valore. Un modello statistico di crescita nel lungo periodo (power law) colloca il prezzo ${c.powerLaw.band}, al ${f.n1(c.powerLaw.residualPercentile)}° percentile: è una descrizione, non una previsione.${note}`,
            `Se si fa un passo indietro, la media di riferimento a ${f.int(200)} settimane passa a ${q(c.wma200)} (+${f.abs(c.wma200GrowthMoMPct)} nell'ultimo mese). Il prezzo attuale vale ${f.n2(c.priceTo200wMA)} volte questa linea di fondo, mentre la fascia statistica della power law lo situa ${c.powerLaw.band} (${f.n1(c.powerLaw.residualPercentile)}° percentile).${note}`,
            `Su un orizzonte di circa quattro anni, la linea della 200 settimane segna ${q(c.wma200)} e continua a salire del ${f.abs(c.wma200GrowthMoMPct)} mese su mese. Con un multiplo di ${f.n2(c.priceTo200wMA)} e una posizione ${c.powerLaw.band} nella power law (${f.n1(c.powerLaw.residualPercentile)}° percentile), abbiamo una fotografia storica e non un oracolo.${note}`
          ])
        },
        pro: {
          title: pickFresh('cycle_value:pt', ['Ciclo e valutazione', 'Metriche di ciclo', '200WMA, Mayer e Power Law']),
          body: pickFresh('cycle_value:p', [
            `200WMA ${q(c.wma200)} (${f.pct(c.wma200GrowthMoMPct)} m/m), prezzo/200WMA ${f.n2(c.priceTo200wMA)}; Mayer Multiple ${f.n2(c.mayerMultiple)}. Power law: fair value ${q(c.powerLaw.fairValue)}, residuo al ${f.n1(c.powerLaw.residualPercentile)}° percentile (${c.powerLaw.band}).${note}`,
            `Valutazione di ciclo: multiplo 200WMA a ${f.n2(c.priceTo200wMA)} (media a ${q(c.wma200)}, ${f.pct(c.wma200GrowthMoMPct)} m/m), Mayer Multiple ${f.n2(c.mayerMultiple)}. Modello power law con fair value ${q(c.powerLaw.fairValue)}, posizione ${c.powerLaw.band} (${f.n1(c.powerLaw.residualPercentile)}° pct).${note}`,
            `Riferimenti pluriennali: 200WMA ${q(c.wma200)} (${f.pct(c.wma200GrowthMoMPct)} m/m), rapporto ${f.n2(c.priceTo200wMA)}×; Mayer ${f.n2(c.mayerMultiple)}; power law fair value ${q(c.powerLaw.fairValue)}, banda ${c.powerLaw.band} (${f.n1(c.powerLaw.residualPercentile)}° percentile).${note}`
          ])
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
    build({ s, f, q, pickFresh }) {
      const fib = s.structure.fibonacci;
      const level = nearestFib(s);
      const ratio = `${f.flex(level.ratio * 100)}%`;
      return {
        title: [
          `Bitcoin sul ritracciamento di Fibonacci del ${ratio}`,
          `Il livello Fibonacci ${ratio} a ${q(level.price)}: una zona di riferimento`,
          `Prezzo vicino alla soglia ${ratio} di Fibonacci`
        ],
        lead: pickFresh('fibonacci:lead', [
          `Il prezzo è vicino al livello di Fibonacci ${ratio}.`,
          `La chiusura si ferma a ${f.abs(level.distancePct)} dal ritracciamento Fibonacci del ${ratio}.`
        ]),
        beginner: {
          title: pickFresh('fibonacci:bt', ['Un livello di Fibonacci vicino', 'Il ritracciamento in corso', 'Soglie di proporzione']),
          body: pickFresh('fibonacci:b', [
            `Il ritracciamento di Fibonacci misura quanto di un movimento precedente (da ${q(fib.swingFrom.price)} a ${q(fib.swingTo.price)}) è stato recuperato o ceduto. Il livello ${ratio} cade a ${q(level.price)}, a ${f.abs(level.distancePct)} dal prezzo. Sono riferimenti spesso osservati dagli operatori: possono attirare reazioni, ma non le garantiscono.`,
            `Prendendo l'oscillazione tra ${q(fib.swingFrom.price)} e ${q(fib.swingTo.price)}, la proporzione del ${ratio} passa per ${q(level.price)}, a soli ${f.abs(level.distancePct)} dalla chiusura. Molti grafici riportano queste soglie come punti di attenzione, sapendo che il prezzo può superarle senza fermarsi.`,
            `A ${f.abs(level.distancePct)} dalla chiusura passa il livello Fibonacci ${ratio} (${q(level.price)}), calcolato sullo swing da ${q(fib.swingFrom.price)} a ${q(fib.swingTo.price)}. Serve come riferimento geometrico per leggere l'ampiezza del movimento.`
          ])
        },
        pro: {
          title: pickFresh('fibonacci:pt', ['Fibonacci', 'Livello di ritracciamento', 'Proporzioni dello swing']),
          body: pickFresh('fibonacci:p', [
            `Swing ${q(fib.swingFrom.price)} (${f.date(fib.swingFrom.time)}) → ${q(fib.swingTo.price)} (${f.date(fib.swingTo.time)}): ${ratio} a ${q(level.price)}, ${f.pct(level.distancePct)} dal prezzo.`,
            `Ritracciamento ${ratio} in area ${q(level.price)} (${f.pct(level.distancePct)} dal close), derivato dallo swing ${q(fib.swingFrom.price)} (${f.date(fib.swingFrom.time)}) – ${q(fib.swingTo.price)} (${f.date(fib.swingTo.time)}).`,
            `Soglia Fibonacci ${ratio} a ${q(level.price)} (distanza ${f.pct(level.distancePct)}), calcolata tra ${f.date(fib.swingFrom.time)} (${q(fib.swingFrom.price)}) e ${f.date(fib.swingTo.time)} (${q(fib.swingTo.price)}).`
          ])
        }
      };
    }
  },
  {
    key: 'value_area',
    glossary: ['Profilo di volume'],
    salience: ({ s }) => s.volumeProfile?.anchored ? 0.4 : 0,
    build({ s, f, q, pickFresh }) {
      const a = s.volumeProfile.anchored;
      const r = s.volumeProfile.recent;
      return {
        title: [
          `Profilo di volume: ${a.position}`,
          `Dove si è scambiato di più: il prezzo ${a.position}`,
          `Fascia degli scambi concentrati attorno a ${q(a.poc)}`
        ],
        lead: pickFresh('value_area:lead', [
          `Nel profilo di volume il prezzo si trova ${a.position}.`,
          `Rispetto alla fascia con più scambi storici (POC a ${q(a.poc)}), il prezzo ${a.position}.`
        ]),
        beginner: {
          title: pickFresh('value_area:bt', ['Dove si è scambiato di più', 'Il profilo di volume', 'Le fasce più scambiate']),
          body: pickFresh('value_area:b', [
            `Il profilo di volume mostra a quali prezzi si è scambiato di più. Il punto di massima concentrazione (POC) è a ${q(a.poc)} e l'area di maggiore concentrazione va da ${q(a.val)} a ${q(a.vah)}. Il prezzo attuale è ${a.position}. Sono zone dove molti operatori hanno acquistato o venduto, quindi spesso fanno da riferimento.`,
            `La maggior parte degli scambi del periodo osservato si è concentrata tra ${q(a.val)} e ${q(a.vah)}, con il picco a ${q(a.poc)}. Oggi il prezzo si trova ${a.position}: sapere dove sono passati più volumi aiuta a riconoscere le fasce in cui il mercato tende a rallentare.`,
            `Guardando la distribuzione dei volumi per fascia di prezzo, il baricentro (POC) cade a ${q(a.poc)} dentro un intervallo tra ${q(a.val)} e ${q(a.vah)}. Con Bitcoin che ${a.position}, quella fascia resta uno dei riferimenti principali sul grafico.`
          ])
        },
        pro: {
          title: pickFresh('value_area:pt', ['Profilo di volume', 'Value area e POC', 'Distribuzione volumi per prezzo']),
          body: pickFresh('value_area:p', [
            `VP ancorato (${f.raw(a.window)}): POC ${q(a.poc)}, VAL ${q(a.val)}, VAH ${q(a.vah)}; ${a.position}.${r ? ` Finestra recente (${f.raw(r.window)}): POC ${q(r.poc)}, VAL ${q(r.val)}, VAH ${q(r.vah)}.` : ''}`,
            `Value area ancorata (${f.raw(a.window)}) compresa tra ${q(a.val)} e ${q(a.vah)} con POC a ${q(a.poc)}; posizione attuale: ${a.position}.${r ? ` Su finestra recente (${f.raw(r.window)}): VAL ${q(r.val)}, POC ${q(r.poc)}, VAH ${q(r.vah)}.` : ''}`,
            `Baricentro volumi (${f.raw(a.window)}) a ${q(a.poc)}, fascia VAL–VAH ${q(a.val)}–${q(a.vah)} (${a.position}).${r ? ` Conferma recente (${f.raw(r.window)}): POC ${q(r.poc)}, range ${q(r.val)}–${q(r.vah)}.` : ''}`
          ])
        }
      };
    }
  },
  {
    key: 'trend_strength',
    glossary: ['ADX'],
    salience: ({ s }) => s.trend.adx <= 18 ? 0.58 : s.trend.adx >= 30 ? 0.62 : 0.3,
    build({ s, f, pickFresh }) {
      const { adx, plusDI, minusDI, adxRegime } = s.trend;
      const weak = adx <= 18;
      const side = plusDI >= minusDI ? 'i compratori' : 'i venditori';
      return {
        title: weak
          ? [
              `ADX a ${f.n1(adx)}: poca direzione, molto rumore`,
              `Un mercato senza un vero trend: ADX a ${f.n1(adx)}`,
              `Fase laterale: la forza direzionale resta bassa (${f.n1(adx)})`
            ]
          : [
              `Trend ${adxRegime}: ADX a ${f.n1(adx)}`,
              `La direzione c'è: ADX a ${f.n1(adx)}`,
              `Forza direzionale definita: ADX a ${f.n1(adx)}`
            ],
        lead: pickFresh('trend_strength:lead', [
          weak ? `L'ADX è a ${f.n1(adx)}: il trend è debole.` : `L'ADX è a ${f.n1(adx)}: il trend ha una direzione definita.`,
          weak ? `Con un ADX fermo a ${f.n1(adx)}, il grafico manca di una tendenza netta.` : `Con l'ADX a ${f.n1(adx)}, la tendenza mostra una struttura leggibile (${adxRegime}).`
        ]),
        beginner: {
          title: pickFresh('trend_strength:bt', ['Quanto è forte il trend', 'Direzione o rumore?', 'La tenuta della tendenza']),
          body: pickFresh('trend_strength:b', [
            `L'ADX misura quanto è forte una tendenza, senza dire se sale o scende. Ora è a ${f.n1(adx)} (${adxRegime}). Gli indicatori direzionali sono ${f.n1(plusDI)} per i compratori e ${f.n1(minusDI)} per i venditori: in questo momento prevalgono ${side}.`,
            `Per capire se il mercato sta seguendo una direzione chiara o se si muove senza meta si guarda l'ADX: oggi segna ${f.n1(adx)} (${adxRegime}). Sul lato direzionale, la componente dei compratori è a ${f.n1(plusDI)} contro ${f.n1(minusDI)} per i venditori, a vantaggio di ${side}.`,
            `Un ADX a ${f.n1(adx)} indica un quadro ${adxRegime}. Da solo misura solo l'intensità della tendenza; affiancando +DI (${f.n1(plusDI)}) e −DI (${f.n1(minusDI)}), si vede che oggi hanno la meglio ${side}.`
          ])
        },
        pro: {
          title: pickFresh('trend_strength:pt', ['ADX e DI', 'Forza direzionale', 'Regime di trend']),
          body: pickFresh('trend_strength:p', [
            `ADX ${f.n1(adx)} (${adxRegime}); +DI ${f.n1(plusDI)} ${plusDI >= minusDI ? '>' : '<'} −DI ${f.n1(minusDI)}.`,
            `Regime direzionale ${adxRegime} con ADX a ${f.n1(adx)}. Bilancio DI: +DI ${f.n1(plusDI)} rispetto a −DI ${f.n1(minusDI)}.`,
            `Intensità trend ADX ${f.n1(adx)} (${adxRegime}); differenziale direzionale +DI ${f.n1(plusDI)} / −DI ${f.n1(minusDI)}.`
          ])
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
