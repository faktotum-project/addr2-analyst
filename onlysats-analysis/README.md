# OnlySats Analysis

Blog statico in italiano per le analisi BTC di addr2. `index.html` si apre anche come file locale. Ogni articolo offre grafico sintetico, grafico tecnico completo e lettura **Principiante** o **Pro**. Il blog è dedicato al medio-lungo periodo: sono pubblicati solo il settimanale (`1w`) e il mensile (`1mo`, visualizzato come `1M`). Ogni articolo include una sezione su Bitcoin come riserva di valore (scarsità, halving, media a 200 settimane, storico della serie), scritta con i soli numeri del report.

## Aggiornamento autonomo

`update.mjs` esegue `btc-ta` per `1w` e `1mo`, usando solo candele **chiuse**. Per ogni nuova candela crea i due testi italiani dai valori del `summary.json`, copia report e grafico nel blog, aggiorna `data.js` e prepara un mini riassunto in `outbox/`. Una seconda esecuzione con la stessa candela non crea duplicati.

```bash
node onlysats-analysis/update.mjs --run
```

Per controllare un report già generato, senza cambiare il sito:

```bash
node onlysats-analysis/update.mjs --import btc-ta-output/<cartella-report> --dry-run
```

Per importarlo davvero, togli `--dry-run`. Il report deve avere `summary.json`, `candles.json` e `chart.html`; `cycle.html` è facoltativo. Il processo si ferma se trova avvisi, dati incoerenti, livelli mancanti o una candela ancora aperta. I file degli articoli sono conservati in `content/reports/`, così il sito può essere ricostruito anche senza le cache locali di `btc-ta`:

```bash
node onlysats-analysis/build.mjs
```

`content/articles.json` contiene i testi. addr2 può rivederli e migliorarli usando il report come unica fonte per i numeri; dopo le modifiche, esegue di nuovo `build.mjs`.

## Come variano gli articoli

`author.mjs` non usa un testo fisso. Per ogni report calcola quanto è notevole ciascun aspetto (movimento della candela, distanza da resistenza o supporto, allineamento delle medie, RSI, volumi, volatilità, divergenze, ciclo, Fibonacci, profilo di volume, ADX, distanza dal massimo) e costruisce l'articolo attorno ai tre più rilevanti: il primo dà titolo e apertura, gli altri due diventano sezioni. Titolo, ordine delle sezioni, frasi, glossario e sezione di lungo periodo cambiano da un articolo all'altro; gli angoli usati di recente vengono penalizzati. Le varianti sono scelte in modo deterministico dall'id dell'articolo, quindi una ricostruzione dà lo stesso testo.

Ogni numero passa da `lib/facts.mjs`: una cifra che nel testo finale non proviene dal `summary.json` (o dalle notizie) fa fallire la generazione. Le metriche di ciclo sono calcolate sull'ultimo dato giornaliero al momento del report: se il prezzo differisce dalla chiusura della candela, l'articolo lo dichiara. `node onlysats-analysis/author.test.mjs` controlla verificatore, filtro notizie e varietà su 40 report simulati; gira anche nel workflow prima di generare.

### Notizie dai digest Addr1

Se per la finestra della candela esistono digest pubblicati, l'articolo include una sezione "notizie" con fino a 3 voci (4 per il mensile), ciascuna con fonte e link. `sync-news.mjs` gira sul PC che ospita Addr1: legge `~/.openclaw/workspace/workspace/output/`, esporta solo i digest con verifica `SUPERATA` e fine esecuzione `OK` nel log, scrive `content/news/<data>-<finestra>.json` e con `--push` fa commit e push. Le voci che contengono previsioni o prezzi istantanei vengono scartate; le notizie restano contesto e non vengono mai presentate come causa del prezzo. Se il PC è spento o non ci sono digest, l'articolo esce lo stesso senza la sezione.

Cron consigliato sul PC (ogni sera dopo i digest, più un recupero prima delle 00:20 UTC):

```cron
PATH=/home/edi/.nvm/versions/node/v24.18.0/bin:/usr/local/bin:/usr/bin:/bin
50 23 * * * cd "/home/edi/Scrivania/FAKTOTUM_project/addr2 - analyst" && node onlysats-analysis/sync-news.mjs --push >> ~/.local/state/onlysats-sync-news.log 2>&1
30 0 * * * cd "/home/edi/Scrivania/FAKTOTUM_project/addr2 - analyst" && node onlysats-analysis/sync-news.mjs --push >> ~/.local/state/onlysats-sync-news.log 2>&1
```

## Aggiornamento pianificato

`.github/workflows/onlysats-update.yml` esegue `update.mjs` su GitHub Actions: ogni lunedì alle 00:20 UTC per `1w` e il giorno 1 alle 00:20 UTC per `1mo`. Se c'è una nuova candela chiusa, il workflow committa su `main` articoli, grafici, `data.js` e `outbox/`, quindi l'archivio si aggiorna da solo. Se un report fallisce, il job fallisce e non pubblica nulla. Dai runner GitHub `api.binance.com` non è raggiungibile, quindi il workflow usa `BTC_TA_BINANCE_SPOT_URL=https://data-api.binance.vision`, l'host pubblico di Binance per gli stessi dati di mercato. Si può avviare a mano da *Actions → OnlySats update → Run workflow*.

## Pubblicazione e Telegram

Il sito è pubblicato su Vercel (https://addr2-analyst.vercel.app, Root Directory `onlysats-analysis`) e si aggiorna a ogni push su `main`. Dopo il push, il workflow esegue `notify-telegram.mjs --wait 600`: attende fino a 10 minuti che il `data.js` pubblico contenga il nuovo articolo e solo allora invia il mini riassunto nel gruppo OnlySats, topic "Analisi tecnica" (`TELEGRAM_CHAT_ID=-1002388482188`, `TELEGRAM_THREAD_ID=2`). Il token del bot è il secret di repository `TELEGRAM_BOT_TOKEN`; senza secret l'invio viene saltato. Lo stato di ogni messaggio (`sent` con l'ID Telegram, oppure `sending`) viene committato in `outbox/`, anche se l'invio fallisce.

Il sender invia soltanto messaggi `pending` creati nelle ultime 48 ore, così non riversa un archivio di messaggi vecchi. Per un invio specifico usa `--id <id>`; per un'anteprima `--dry-run`. Se l'esito della richiesta è incerto, il messaggio resta in stato `sending` per evitare un reinvio cieco: prima di riprovare va verificato il gruppo.

Le fonti CEX hanno condizioni di riutilizzo proprie, descritte in `btc-ta/THIRD_PARTY_NOTICES.md`. Verifica i permessi prima della pubblicazione commerciale. `onchain-ohlcv` è un prototipo che copre solo una parte del mercato.
