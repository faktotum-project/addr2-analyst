// Narrative angles. Each story reads one aspect of the report, says how notable it is (salience),
// and offers several genuinely distinct phrasings for the Pro reading. Numbers come only
// from ctx.s (the btc-ta summary) through ctx.f formatters; nothing predicts or explains price moves.
import { isInside } from './beginner.mjs';

const where = (price, level) => price >= level ? 'sopra' : 'sotto';

const count = (f, value, one, many) => `${f.int(value)} ${value === 1 ? one : many}`;

function describeTouches(f, level) {
  const total = `${f.int(level.touches)} pivot`;
  if (level.highs === undefined) return total;
  const parts = [
    level.highs && count(f, level.highs, 'massimo', 'massimi'),
    level.lows && count(f, level.lows, 'minimo', 'minimi')
  ].filter(Boolean);
  return `${total} (${parts.join(', ')})`;
}
const zoneRange = (q, zone) => (zone.low === zone.high ? '' : `, zona ${q(zone.low)}–${q(zone.high)}`);

export const stories = [
  {
    key: 'momentum_move',
    salience: ({ s, p }) => Math.min(1, Math.abs(s.price.changePct) / p.bigMove) * 0.95,
    build({ s, f, p, q, pickFresh, px, up }) {
      const change = s.price.changePct;
      const size = Math.abs(change) < p.bigMove / 3 ? 'contenuto' : Math.abs(change) < p.bigMove ? 'marcato' : 'ampio';
      const move = f.abs(change);
      const spread = (s.price.high - s.price.low) / s.price.low * 100;
      const closePos = Math.round((s.price.last - s.price.low) / Math.max(1e-9, s.price.high - s.price.low) * 100);
      const atrTimes = (s.price.high - s.price.low) / s.volatility.atr;
      return {
        lead: pickFresh('momentum_move:lead', [
          `${p.Cap} si è chiuso con un movimento ${size} ${up ? 'al rialzo' : 'al ribasso'}.`,
          `Il bilancio ${p.of} segna una variazione ${size === 'ampio' ? 'ampia' : size === 'marcato' ? 'marcata' : 'contenuta'} ${up ? 'verso l\'alto' : 'verso il basso'}.`,
          `Sulla candela appena conclusa il saldo è ${up ? 'positivo' : 'negativo'}, con uno spostamento ${size}.`
        ]),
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
    salience: ({ ath, ref }) => {
      const gap = Math.abs((ref / ath - 1) * 100);
      return gap < 8 ? 0.92 : Math.min(0.62, 0.3 + gap / 100);
    },
    build({ s, f, q, pickFresh, ath, ref, note }) {
      const gap = (ref / ath - 1) * 100;
      const needed = (ath / ref - 1) * 100;
      return {
        lead: pickFresh('ath_gap:lead', [
          `Il prezzo è ${f.abs(gap)} sotto la chiusura più alta della serie.`,
          `La chiusura più alta della serie dista ${f.abs(gap)} dal livello attuale.`,
          `Rispetto al picco di chiusura storico (${q(ath)}), lo scarto attuale è del ${f.abs(gap)}.`
        ]),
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
    salience: ({ resDist }) => resDist <= 5 ? 1 - resDist / 5.5 : 0,
    build({ s, f, q, pickFresh, resistance, resDist, zones }) {
      const level = s.structure.resistances[0];
      const next = s.structure.resistances[1];
      const inside = isInside(s.price.last, zones.resistance);
      const range = zoneRange(q, zones.resistance);
      const touches = describeTouches(f, level);
      const other = next ? ` Tra i livelli elencati segue R2 a ${q(next.price)} (${f.pct((next.price / s.price.last - 1) * 100)}).` : '';
      return {
        lead: pickFresh('resistance_near:lead', [
          inside && `La chiusura è già dentro la zona di resistenza R1, intorno a ${q(resistance)}.`,
          inside && `Il prezzo sta mettendo alla prova la zona R1, con media a ${q(resistance)}.`,
          !inside && `Il prezzo è a ${f.abs(resDist)} dalla media della resistenza più vicina.`,
          !inside && `La resistenza più vicina, ${q(resistance)}, si trova a ${f.abs(resDist)} dalla chiusura.`,
          !inside && `Sopra la chiusura resta poco margine prima dell'ostacolo a ${q(resistance)}.`
        ]),
        pro: {
          title: pickFresh('resistance_near:pt', ['Resistenza prossima', 'R1 e livelli superiori', 'Test della resistenza più vicina']),
          body: pickFresh('resistance_near:p', [
            `R1 ${q(resistance)} (${f.pct(resDist)})${range}: ${touches}, ultimo ${f.date(level.lastTouch)}, forza ${f.n1(level.strength)}.${other}`,
            `Resistenza più vicina a ${q(resistance)} (${f.pct(resDist)} dal close)${range}. Contiene ${touches} fino al ${f.date(level.lastTouch)}, con forza ${f.n1(level.strength)}.${other}`,
            `Zona R1 con media ${q(resistance)} (${f.pct(resDist)})${range}. Pivot raccolti: ${touches}, ultimo ${f.date(level.lastTouch)}; punteggio forza ${f.n1(level.strength)}.${other}`
          ])
        }
      };
    }
  },
  {
    key: 'support_near',
    salience: ({ supDist }) => supDist <= 5 ? 1 - supDist / 5.5 : 0,
    build({ s, f, q, pickFresh, support, supDist, zones }) {
      const level = s.structure.supports[0];
      const next = s.structure.supports[1];
      const inside = isInside(s.price.last, zones.support);
      const range = zoneRange(q, zones.support);
      const touches = describeTouches(f, level);
      const other = next ? ` Tra i livelli elencati segue S2 a ${q(next.price)} (${f.pct((next.price / s.price.last - 1) * 100)}).` : '';
      return {
        lead: pickFresh('support_near:lead', [
          inside && `La chiusura è già dentro la zona di supporto S1, intorno a ${q(support)}.`,
          inside && `Il prezzo sta mettendo alla prova la zona S1, con media a ${q(support)}.`,
          !inside && `Il prezzo è a ${f.abs(supDist)} dalla media del supporto più vicino.`,
          !inside && `Il supporto più vicino, ${q(support)}, dista ${f.abs(supDist)} dalla chiusura.`,
          !inside && `Sotto la chiusura c'è poco spazio prima dell'area di supporto a ${q(support)}.`
        ]),
        pro: {
          title: pickFresh('support_near:pt', ['Supporto prossimo', 'S1 e livelli inferiori', 'Test del supporto più vicino']),
          body: pickFresh('support_near:p', [
            `S1 ${q(support)} (${f.pct(-supDist)})${range}: ${touches}, ultimo ${f.date(level.lastTouch)}, forza ${f.n1(level.strength)}.${other}`,
            `Supporto più vicino a ${q(support)} (${f.pct(-supDist)} dal close)${range}. Contiene ${touches} fino al ${f.date(level.lastTouch)}, con forza ${f.n1(level.strength)}.${other}`,
            `Zona S1 con media ${q(support)} (${f.pct(-supDist)})${range}. Pivot raccolti: ${touches}, ultimo ${f.date(level.lastTouch)}; punteggio forza ${f.n1(level.strength)}.${other}`
          ])
        }
      };
    }
  },
  {
    key: 'ema_alignment',
    salience: ({ s }) => {
      const { ema20, ema50 } = s.trend;
      if (!Number.isFinite(ema20) || !Number.isFinite(ema50)) return 0;
      const cross = s.trend.lastEma20_50Cross;
      if (cross && cross.barsAgo <= 6) return 0.9;
      const a = s.price.last >= ema20, b = ema20 >= ema50;
      return a !== b ? 0.7 : 0.42;
    },
    build({ s, f, q, pickFresh }) {
      const { ema20, ema50, adx, plusDI, minusDI, adxRegime } = s.trend;
      const a = s.price.last >= ema20, b = ema20 >= ema50;
      const cross = s.trend.lastEma20_50Cross;
      const aligned = a === b;
      const caseKey = a && b ? 'bull' : !a && !b ? 'bear' : a ? 'recovery' : 'pullback';
      const copy = {
        bull: {
          leads: [
            'Prezzo e medie sono allineati al rialzo.',
            'Il prezzo si mantiene sopra sia la media breve sia quella lunga.',
            'L\'ordine tra prezzo e medie mobili resta orientato verso l\'alto.'
          ]
        },
        bear: {
          leads: [
            'Prezzo e medie sono allineati al ribasso.',
            'Il prezzo resta sotto sia la media a breve sia quella più lenta.',
            'Le medie mobili descrivono ancora una struttura orientata al ribasso.'
          ]
        },
        recovery: {
          leads: [
            'Il prezzo è sopra la media breve, ma la media breve è ancora sotto quella lunga.',
            'La chiusura ha superato la media breve, mentre le due medie restano ancora invertite.',
            'Si vede un recupero sul prezzo, ma le medie mobili non hanno ancora completato il riallineamento.'
          ]
        },
        pullback: {
          leads: [
            'Il prezzo è sotto la media breve, mentre la media breve resta sopra quella lunga.',
            'La chiusura scivola sotto la media a breve, senza però invertire il quadro di fondo.',
            'Le medie restano impostate al rialzo, ma il prezzo ha perso il contatto con quella più veloce.'
          ]
        }
      }[caseKey];
      const crossPro = cross ? `ultimo cross 20/50 ${cross.dir === 'down' ? 'ribassista' : 'rialzista'} ${f.int(cross.barsAgo)} barre fa; ` : '';
      const w20 = where(s.price.last, ema20);
      const w50 = where(s.price.last, ema50);
      return {
        lead: pickFresh(`ema_alignment:${caseKey}:lead`, copy.leads),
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
    salience: ({ s }) => Math.min(0.95, Math.abs(s.momentum.rsi - 50) / 22),
    build({ s, f, pickFresh }) {
      const { rsi, rsiPrev, macd, macdSignal, macdHist, macdHistSlope, stochK, stochD } = s.momentum;
      const mood = rsi >= 70 ? 'forza elevata' : rsi <= 30 ? 'debolezza elevata' : rsi >= 55 ? 'spinta positiva' : rsi <= 45 ? 'spinta debole' : 'equilibrio';
      return {
        lead: pickFresh('rsi:lead', [
          `Il momentum mostra ${mood}, con l'RSI a ${f.n1(rsi)}.`,
          `Sulla velocità del movimento prevale ${mood}: l'RSI segna ${f.n1(rsi)}.`,
          `Con l'RSI a ${f.n1(rsi)}, la spinta del periodo indica ${mood}.`
        ]),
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
    salience: ({ s }) => {
      const v = s.volume.vsSma20;
      if (!Number.isFinite(v)) return 0;
      return v >= 1.4 || v <= 0.6 ? 0.78 : 0.15;
    },
    build({ s, f, p, q, pickFresh }) {
      const v = s.volume.vsSma20;
      const obvPos = s.volume.obvAboveEma ? 'sopra' : 'sotto';
      const vwapPro = Number.isFinite(s.volume.anchoredVwap)
        ? ` VWAP ancorato (dal ${f.date(s.volume.vwapAnchor)}) a ${q(s.volume.anchoredVwap)}, prezzo ${where(s.price.last, s.volume.anchoredVwap)}.`
        : '';
      return {
        lead: pickFresh('volume:lead', [
          `Il volume è ${f.times(v)} la media delle ultime ${f.int(20)} barre.`,
          `Gli scambi del periodo valgono ${f.times(v)} la media recente.`,
          `La partecipazione sul mercato segna ${f.times(v)} la media delle ultime ${f.int(20)} ${p.pl}.`
        ]),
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
        lead: pickFresh('volatility:lead', [
          low ? 'La volatilità si è compressa.' : high ? 'La volatilità è tra le più alte della storia recente.' : `L'oscillazione media ${p.of} è il ${f.abs(v.atrPct)} del prezzo.`,
          low ? `Le bande si stringono al ${f.int(v.bbWidthPercentile)}° percentile.` : high ? `Le oscillazioni si ampliano fino al ${f.int(v.bbWidthPercentile)}° percentile.` : `La volatilità resta intermedia, al ${f.int(v.bbWidthPercentile)}° percentile recente.`
        ]),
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
    salience: ({ s }) => (s.momentum.divergences || []).some(d => d.barsAgo <= 8) ? 0.78 : 0,
    build({ s, f, p, q, pickFresh }) {
      const d = s.momentum.divergences.filter(item => item.barsAgo <= 8).sort((a, b) => a.barsAgo - b.barsAgo)[0];
      const bull = d.type === 'bullish';
      return {
        lead: pickFresh('divergence:lead', [
          `Sull'RSI c'è una divergenza ${bull ? 'rialzista' : 'ribassista'} recente.`,
          `Prezzo e RSI hanno disegnato una divergenza ${bull ? 'rialzista' : 'ribassista'} ${f.int(d.barsAgo)} ${p.pl} fa.`
        ]),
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
    salience: ({ s }) => {
      const c = s.cycle;
      if (!c) return 0;
      return c.priceTo200wMA <= 1.15 || c.priceTo200wMA >= 2.5 ? 0.9 : 0.5;
    },
    build({ s, f, q, pickFresh, note }) {
      const c = s.cycle;
      return {
        lead: pickFresh('cycle_value:lead', [
          `Rispetto alla media di lungo periodo, il prezzo vale ${f.n2(c.priceTo200wMA)} volte la media a ${f.int(200)} settimane.`,
          `Sul ciclo pluriennale, la media a ${f.int(200)} settimane è a ${q(c.wma200)} e la power law colloca Bitcoin ${c.powerLaw.band}.`,
          `Allargando lo sguardo a quattro anni, il rapporto con la media a ${f.int(200)} settimane segna ${f.n2(c.priceTo200wMA)}.`
        ]),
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
    salience: ({ s }) => {
      const near = nearestFib(s);
      return near && Math.abs(near.distancePct) <= 3 ? 0.66 : 0;
    },
    build({ s, f, q, pickFresh }) {
      const fib = s.structure.fibonacci;
      const level = nearestFib(s);
      const ratio = `${f.flex(level.ratio * 100)}%`;
      return {
        lead: pickFresh('fibonacci:lead', [
          `Il prezzo è vicino al livello di Fibonacci ${ratio}.`,
          `La chiusura si ferma a ${f.abs(level.distancePct)} dal ritracciamento Fibonacci del ${ratio}.`
        ]),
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
    salience: ({ s }) => s.volumeProfile?.anchored ? 0.4 : 0,
    build({ s, f, q, pickFresh }) {
      const a = s.volumeProfile.anchored;
      const r = s.volumeProfile.recent;
      return {
        lead: pickFresh('value_area:lead', [
          `Nel profilo di volume il prezzo si trova ${a.position}.`,
          `Rispetto alla fascia con più scambi storici (POC a ${q(a.poc)}), il prezzo si trova ${a.position}.`
        ]),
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
    salience: ({ s }) => s.trend.adx <= 18 ? 0.58 : s.trend.adx >= 30 ? 0.62 : 0.3,
    build({ s, f, pickFresh }) {
      const { adx, plusDI, minusDI, adxRegime } = s.trend;
      const weak = adx <= 18;
      return {
        lead: pickFresh('trend_strength:lead', [
          weak ? `L'ADX è a ${f.n1(adx)}: il trend è debole.` : `L'ADX è a ${f.n1(adx)}: il trend ha una direzione definita.`,
          weak ? `Con un ADX fermo a ${f.n1(adx)}, il grafico manca di una tendenza netta.` : `Con l'ADX a ${f.n1(adx)}, la tendenza mostra una struttura leggibile (${adxRegime}).`
        ]),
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
