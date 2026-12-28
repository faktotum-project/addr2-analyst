# OnlySats Analysis: istruzioni per addr2

Quando aggiorni questo blog:

- Usa `node onlysats-analysis/update.mjs --run` per creare il report mensile (`1mo`, una volta al mese, candela chiusa). Il blog copre solo il lungo periodo mensile: non aggiungere analisi 4h, 1d o 1w. Se il report fallisce, fermati e rendi visibile l'errore; non pubblicare dati parziali.
- Ogni analisi ha una sola lettura, gratuita, scritta da `lib/reading.mjs`: introduzione e tre sezioni sempre uguali ("Cosa è successo", "Dove siamo nel lungo periodo", "Cosa osservare"), prima il significato e poi il numero. I limiti di parole, numeri e termini tecnici sono in `lib/readability.mjs`. Ogni numero passa da `lib/facts.mjs`: una cifra non registrata ferma la pubblicazione. Dopo una modifica esegui `refresh.mjs`, `build.mjs` e tutti i test `*.test.mjs`.
- Le notizie arrivano da `content/news/` (esportate con `sync-news.mjs`) e sono solo contesto, mai una causa del prezzo. La sezione sulla rete nasce in `lib/onchain-section.mjs` dai soli dati di `content/onchain/<id>.json`: descrive la rete e non è un segnale di prezzo.
- Se migliori i testi in `content/articles.json`, usa soltanto i numeri del relativo `content/reports/<id>/summary.json`. Spiega i termini quando compaiono e lascia gli indicatori alle tabelle dei dati tecnici. Metti in evidenza i punti forti di Bitcoin (riserva di valore, scarsità, orizzonte pluriennale) senza nascondere volatilità e drawdown. Non presentare un punteggio come previsione.
- Ricostruisci il sito con `node onlysats-analysis/build.mjs` dopo modifiche ai testi (rigenera `index.html`, `data.js`, `llms.txt` e le pagine HTML dedicate in `analisi/`; la home si modifica in `lib/home.mjs`, con i dati JSON-LD di `lib/structured-data.mjs`). Verifica che `data.js`, `analisi/*.html` e i grafici corrispondano ai report.
- Pubblica con il servizio di hosting configurato. Esegui `notify-telegram.mjs` soltanto quando la nuova pagina pubblica è raggiungibile e il canale Telegram è configurato. Non inviare messaggi per bozze o deploy falliti.
- Non riprovare automaticamente un messaggio rimasto in stato `sending`: l'esito Telegram è incerto e un secondo invio può duplicarlo.
