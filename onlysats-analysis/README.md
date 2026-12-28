# OnlySats Analysis

Blog statico in italiano per le analisi BTC di addr2. `index.html` e le singole pagine in `analisi/<id>.html` si aprono anche come file locali. Ogni report mensile ha una pagina HTML dedicata con uno tra 4 layout grafici a rotazione (`editorial`, `briefing`, `dossier`, `levels`), grafico sintetico adattato, grafico tecnico completo e lettura **Principiante** o **Pro**. Il blog è dedicato al lungo periodo: esce un solo report al mese (`1mo`, visualizzato come `1M`). Ogni articolo include una sezione su Bitcoin come riserva di valore (scarsità, halving, media a 200 settimane, storico della serie), scritta con i soli numeri del report.

## Aggiornamento autonomo

`update.mjs` esegue `btc-ta` su `1mo` con `--closed-only` e `--no-cache` (dati sempre aggiornati al momento della produzione). Per ogni nuova candela mensile chiusa crea i due testi italiani dai valori del `summary.json`, copia report e grafico nel blog, aggiorna `data.js`, genera la pagina dedicata in `analisi/<id>.html` e prepara un mini riassunto in `outbox/`. Una seconda esecuzione con la stessa candela non crea duplicati.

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

`author.mjs` non usa un testo fisso. Per ogni report calcola quanto è notevole ciascun aspetto (movimento della candela, distanza da resistenza o supporto, allineamento delle medie, RSI, volumi, volatilità, divergenze, ciclo, Fibonacci, profilo di volume, ADX, distanza dal massimo) e costruisce l'articolo attorno ai tre più rilevanti: il primo dà titolo e apertura, gli altri due diventano sezioni. Questa struttura vale per la lettura Pro. La lettura Principiante (`lib/beginner.mjs`) ha invece tre sezioni fisse e i limiti di leggibilità di `lib/readability.mjs`. Titolo, frasi e glossario cambiano da un articolo all'altro; gli angoli usati di recente vengono penalizzati. Le varianti sono scelte in modo deterministico dall'id dell'articolo, quindi una ricostruzione dà lo stesso testo.

Ogni numero passa da `lib/facts.mjs`: una cifra che nel testo finale non proviene dal `summary.json` (o dalle notizie) fa fallire la generazione. Le metriche di ciclo sono calcolate sull'ultimo dato giornaliero al momento del report: se il prezzo differisce dalla chiusura della candela, l'articolo lo dichiara. `node onlysats-analysis/author.test.mjs` controlla verificatore, filtro notizie e varietà su 40 report simulati; gira anche nel workflow prima di generare.

### Notizie dai digest Addr1

Se per la finestra della candela esistono digest pubblicati, l'articolo include una sezione "notizie" con fino a 3 voci (4 per il mensile), ciascuna con fonte e link. `sync-news.mjs` gira sul PC che ospita Addr1: legge `~/.openclaw/workspace/workspace/output/`, esporta solo i digest con verifica `SUPERATA` e fine esecuzione `OK` nel log, scrive `content/news/<data>-<finestra>.json` e con `--push` fa commit e push. Le voci che contengono previsioni o prezzi istantanei vengono scartate; le notizie restano contesto e non vengono mai presentate come causa del prezzo. Se il PC è spento o non ci sono digest, l'articolo esce lo stesso senza la sezione.

Cron consigliato sul PC (ogni sera dopo i digest, più un recupero prima delle 00:20 UTC):

```cron
PATH=/home/edi/.nvm/versions/node/v24.18.0/bin:/usr/local/bin:/usr/bin:/bin
50 23 * * * cd "/home/edi/Scrivania/FAKTOTUM_project/addr2 - analyst" && node onlysats-analysis/sync-news.mjs --push >> ~/.local/state/onlysats-sync-news.log 2>&1
30 0 * * * cd "/home/edi/Scrivania/FAKTOTUM_project/addr2 - analyst" && node onlysats-analysis/sync-news.mjs --push >> ~/.local/state/onlysats-sync-news.log 2>&1
```

## OnlySats Pro: lettura a pagamento con dati on-chain

La lettura **Principiante** è gratuita. La lettura **Pro**, con la sezione on-chain, si sblocca con un pagamento Lightning (predefinito: 5000 sats per 30 giorni, valido per tutte le analisi, anche quelle in archivio).

Repository e sito sono pubblici, quindi il testo Pro non viene mai pubblicato in chiaro. `update.mjs` lo cifra con AES-256-GCM, usando una chiave per articolo derivata da `ONLYSATS_PRO_KEY` (`lib/seal.mjs`). In `content/articles.json` e in `data.js` ci sono solo le buste cifrate (`proSealed`, `onchainSealed`), e `build.mjs` si ferma se trova un testo Pro in chiaro. Le funzioni Vercel in `api/pro/` gestiscono l'accesso:

| Endpoint | Cosa fa |
|---|---|
| `GET /api/pro/invoice` | prezzo e durata dell'accesso |
| `POST /api/pro/invoice` | crea una fattura Lightning su LNbits (scade dopo 15 minuti) |
| `GET /api/pro/status?hash=` | se la fattura è pagata, restituisce un codice di accesso firmato (HMAC) che scade 30 giorni dopo il pagamento |
| `POST /api/pro/keys` | in cambio del codice di accesso, restituisce le chiavi degli articoli; il browser le usa per decifrare il testo |

Il server non conserva nessuno stato: il codice di accesso resta nel browser e si può copiare su un altro dispositivo (link "Copia il codice di accesso", poi "Hai già un codice di accesso?"). Chiedere di nuovo lo stato della stessa fattura restituisce un codice con la stessa scadenza.

Configurazione:

| Dove | Variabile | Valore |
|---|---|---|
| GitHub (secret) e Vercel | `ONLYSATS_PRO_KEY` | 32 byte casuali in base64 (`openssl rand -base64 32`), la **stessa** chiave in entrambi |
| Vercel | `LNBITS_URL` | URL HTTPS dell'istanza LNbits |
| Vercel | `LNBITS_INVOICE_KEY` | chiave *Invoice/read* del wallet: crea e legge fatture, ma non può spendere |
| Vercel (facoltative) | `ONLYSATS_PRO_PRICE_SATS`, `ONLYSATS_PRO_DAYS` | prezzo e durata, predefiniti 5000 e 30 |

In locale la chiave si legge da `ONLYSATS_PRO_KEY` oppure da `~/.config/onlysats/pro-key`. Se si cambia la chiave, va ricifrato tutto. Chi perde la chiave non può più modificare i testi Pro già pubblicati. Per correggere un testo Pro:

```bash
node onlysats-analysis/pro-text.mjs export <id> > /tmp/pro.json   # fuori dal repository
node onlysats-analysis/pro-text.mjs import <id> /tmp/pro.json && node onlysats-analysis/build.mjs
```

Limiti noti: i report (`content/reports/`) e i grafici tecnici restano pubblici, perché a pagamento c'è la lettura; i testi Pro pubblicati prima di questa modifica restano visibili nella cronologia git.

### Dati on-chain dal full node

`sync-onchain.mjs` gira sul PC del nodo Bitcoin Core (stesse variabili del provider `node` di btc-ta: `BTC_NODE_DATADIR`, `BTC_NODE_RPC`). Per ogni periodo 1W e 1M chiuso calcola, con `getblockstats` su tutti i blocchi del periodo:

- blocchi minati rispetto a quelli attesi e intervallo medio;
- hashrate medio (`getnetworkhashps` sui blocchi del periodo) e variazione della difficoltà;
- transazioni, peso medio dei blocchi, quota SegWit e variazione del set UTXO;
- commissioni totali, fee rate mediano e al 90° percentile, quota delle fee sui ricavi dei miner;
- emissione, offerta in circolazione a fine periodo e inflazione annualizzata. La sovvenzione di ogni blocco viene confrontata con quella prevista dal protocollo.

Il risultato va in `content/onchain/<id>.json`, con lo stesso id dell'articolo. Un blocco appartiene al periodo se il suo *median time past* (BIP113) cade nel periodo: è un criterio deterministico, perché il valore non diminuisce mai con l'altezza. Un periodo viene esportato solo dopo la sua fine, quando esiste un blocco successivo e l'ultimo blocco del periodo ha almeno 6 conferme. Con `--push` il file viene committato e pushato su `main` (solo se il repository locale è su `main`). Il push avvia il workflow, che aggiunge la sezione cifrata alla lettura Pro dell'articolo corrispondente (`update.mjs --attach-onchain`). Il testo segue le stesse regole del resto dell'articolo: ogni numero passa da `lib/facts.mjs` e il confronto con il periodo precedente compare solo se quel periodo è stato esportato.

L'articolo esce alle 00:20 UTC. La sezione on-chain si aggiunge qualche ora dopo, quando il periodo è definitivo. Cron consigliato sul PC del nodo (ogni notte; se non c'è niente di nuovo non fa nulla):

```cron
PATH=/home/edi/.nvm/versions/node/v24.18.0/bin:/usr/local/bin:/usr/bin:/bin
15 4 * * * cd "/home/edi/Scrivania/FAKTOTUM_project/addr2 - analyst" && BTC_NODE_DATADIR="/home/edi/Scrivania/FullNodeBTC - bitcode/datadir" node onlysats-analysis/sync-onchain.mjs --push >> ~/.local/state/onlysats-sync-onchain.log 2>&1
```

Verifiche offline: `node onlysats-analysis/onchain.test.mjs` e `node onlysats-analysis/pro.test.mjs` (girano anche nel workflow).

## Aggiornamento pianificato

`.github/workflows/onlysats-update.yml` esegue `update.mjs` su GitHub Actions il giorno 1 di ogni mese alle 00:20 UTC per il report mensile `1mo`. Se c'è una nuova candela mensile chiusa, il workflow committa su `main` articoli, pagine `analisi/`, grafici, `data.js` e `outbox/`, quindi l'archivio si aggiorna da solo. Se il report fallisce, il job fallisce e non pubblica nulla. Dai runner GitHub `api.binance.com` non è raggiungibile, quindi il workflow usa `BTC_TA_BINANCE_SPOT_URL=https://data-api.binance.vision`, l'host pubblico di Binance per gli stessi dati di mercato. Si può avviare a mano da *Actions → OnlySats update → Run workflow*.

## Pubblicazione e Telegram

Il sito è pubblicato su Vercel (https://addr2-analyst.vercel.app, Root Directory `onlysats-analysis`) e si aggiorna a ogni push su `main`. Dopo il push, il workflow esegue `notify-telegram.mjs --wait 600`: attende fino a 10 minuti che il `data.js` pubblico contenga il nuovo articolo e solo allora invia il mini riassunto nel gruppo OnlySats, topic "Analisi tecnica" (`TELEGRAM_CHAT_ID=-1002388482188`, `TELEGRAM_THREAD_ID=2`). Il token del bot è il secret di repository `TELEGRAM_BOT_TOKEN`; senza secret l'invio viene saltato. Lo stato di ogni messaggio (`sent` con l'ID Telegram, oppure `sending`) viene committato in `outbox/`, anche se l'invio fallisce.

Il sender invia soltanto messaggi `pending` creati nelle ultime 48 ore, così non riversa un archivio di messaggi vecchi. Per un invio specifico usa `--id <id>`; per un'anteprima `--dry-run`. Se l'esito della richiesta è incerto, il messaggio resta in stato `sending` per evitare un reinvio cieco: prima di riprovare va verificato il gruppo.

Le fonti CEX hanno condizioni di riutilizzo proprie, descritte in `btc-ta/THIRD_PARTY_NOTICES.md`. Verifica i permessi prima della pubblicazione commerciale. `onchain-ohlcv` è un prototipo che copre solo una parte del mercato.
