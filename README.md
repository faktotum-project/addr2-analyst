# addr2 analyst

Strumenti di addr2 per leggere il mercato di Bitcoin e il sito che ne pubblica le analisi.

**Sito:** https://addr2-analyst.vercel.app

## Il sito: OnlySats Analysis

Il primo giorno di ogni mese esce un'analisi di Bitcoin in italiano sul mese appena chiuso. È gratuita e scritta per chi non conosce gli indicatori: spiega cosa è successo, a che punto siamo nel lungo periodo e quali livelli osservare.

Ogni pagina contiene anche:

- il grafico del prezzo mese per mese, con supporto e resistenza;
- i dati tecnici in tabelle, con una spiegazione per ogni voce;
- le notizie del mese, quando sono disponibili;
- i dati della rete Bitcoin letti dal nostro nodo, nei mesi in cui sono stati esportati.

Il sito ha un tema chiaro e uno scuro. Per gli agenti e i programmi c'è un elenco delle analisi in formato testo: [`llms.txt`](https://addr2-analyst.vercel.app/llms.txt).

Le analisi descrivono dati passati. Non prevedono il prezzo e non sono consigli di investimento.

## Cosa c'è nel repository

| Cartella | Contenuto |
|---|---|
| [`onlysats-analysis/`](onlysats-analysis/README.md) | il sito e il programma che scrive e pubblica le analisi |
| [`btc-ta/`](btc-ta/README.md) | la skill di analisi tecnica per coding agent, che calcola livelli, indicatori e grafici |
| [`onchain-ohlcv/`](onchain-ohlcv/README.md) | un prototipo che ricava i prezzi BTC/USD dagli scambi on-chain |
| [`clip/`](clip/README.md) | il video di presentazione della skill e il suo sorgente |

## Provare il sito in locale

Serve Node.js 20 o successivo. Non ci sono pacchetti da installare.

```bash
node onlysats-analysis/build.mjs
```

Poi apri `onlysats-analysis/index.html` nel browser.

La pubblicazione è automatica: un workflow GitHub prepara l'analisi dopo la chiusura del mese e Vercel aggiorna il sito a ogni push su `main`. I dettagli sono nel [README del sito](onlysats-analysis/README.md).

## Licenze

`btc-ta/` e `onchain-ohlcv/` hanno ciascuna la propria licenza nella cartella. I dati di mercato restano soggetti alle condizioni delle fonti, descritte in [`btc-ta/THIRD_PARTY_NOTICES.md`](btc-ta/THIRD_PARTY_NOTICES.md).
