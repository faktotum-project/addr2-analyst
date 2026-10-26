# OnlySats Analysis: istruzioni per addr2

Quando aggiorni questo blog:

- Usa `node onlysats-analysis/update.mjs --run` per creare articoli da candele chiuse nei timeframe 1w e 1mo. Il blog copre solo il medio-lungo periodo: non aggiungere analisi 4h o 1d. Se uno dei report fallisce, fermati e rendi visibile l'errore; non pubblicare dati parziali.
- I testi sono generati da `author.mjs` con angolo, titolo, ordine delle sezioni e frasi che variano in base ai dati del report; ogni numero passa da `lib/facts.mjs` e una cifra non registrata ferma la pubblicazione. Per aggiungere varianti o angoli modifica `lib/stories.mjs` e lancia `node onlysats-analysis/author.test.mjs`. Le notizie di contesto arrivano da `content/news/` (esportate con `sync-news.mjs` dai digest Addr1 pubblicati): sono solo contesto, mai una causa del prezzo.
- Se migliori i testi in `content/articles.json`, usa soltanto i numeri del relativo `content/reports/<id>/summary.json`. Conserva due letture realmente diverse: Principiante spiega termini e contesto, Pro indica indicatori, livelli e condizioni. Metti in evidenza i punti forti di Bitcoin (riserva di valore, scarsità, orizzonte pluriennale) senza nascondere volatilità e drawdown. Non presentare un punteggio come previsione.
- Ricostruisci il sito con `node onlysats-analysis/build.mjs` dopo modifiche ai testi. Verifica che `data.js` e i grafici corrispondano ai report.
- Pubblica con il servizio di hosting configurato. Esegui `notify-telegram.mjs` soltanto quando la nuova pagina pubblica è raggiungibile e il canale Telegram è configurato. Non inviare messaggi per bozze o deploy falliti.
- Non riprovare automaticamente un messaggio rimasto in stato `sending`: l'esito Telegram è incerto e un secondo invio può duplicarlo.
- La lettura Pro è a pagamento (Lightning) e viene pubblicata solo cifrata: non scrivere mai testo Pro in chiaro in `content/articles.json`, `data.js` o nei messaggi Telegram. Per modificarla usa `pro-text.mjs export/import`. La sezione on-chain si basa solo su `content/onchain/<id>.json`, esportato dal nodo con `sync-onchain.mjs`: descrive la rete e non è un segnale di prezzo.
