# Hub personale per papà: piano di lavoro

Ultimo aggiornamento: 9 dicembre 2026 (aggiunti portafogli e budget)

## Obiettivo
Un unico sito, da usare come pagina iniziale sul PC, che raccoglie finanza, notizie, media e strumenti quotidiani, tradotto in italiano dove serve, modulare (riquadri aggiungibili) e pronto per tablet e telefono in futuro.

## Vincolo
Tutto gratuito: piani free di Vercel, Supabase e DeepL; dati di borsa da TradingView (grafici) e Yahoo Finance (prezzi); dove non esiste un servizio gratuito lo costruiamo noi.

## Stack
- **Next.js** (React, TypeScript) con hosting su **Vercel**
- **Supabase** per login, impostazioni, promemoria, preferenze e storico letture
- Repository GitHub privato di Pierluigi

## Passo 1: base dell'hub e moduli
- Dashboard a riquadri: aggiungere, nascondere e riordinare i moduli
- Registro dei moduli: ogni modulo è un componente indipendente, così se ne aggiungono altri facilmente
- Strumenti iniziali: orologio e data, calcolatrice, ricerca web, link rapidi (Fineco, Investing, ecc.), promemoria
- Impostazioni salvate nel browser e, una volta configurato, su Supabase
- Interfaccia in italiano, caratteri leggibili, tema chiaro e scuro

## Passo 2: notizie e media
- Aggregatore RSS dai siti preferiti, con traduzione automatica in italiano
- YouTube: canali scelti, nuovi video evidenziati (feed RSS dei canali)
- Podcast Spotify: player incorporato fisso che continua mentre si naviga
- Personalizzazione: punteggio per argomento e fonte in base a ciò che apre e salva

## Passo 3: analisi tecnica di borsa
- Grafici candele, barre, linee, Heikin-Ashi, area
- Indicatori: medie mobili, RSI, MACD, Bollinger, volumi e altri
- Strumenti di disegno, watchlist, confronto titoli, obbligazioni
- Fatto: grafico TradingView gratuito incorporato, watchlist e confronto

## Passo 4: portafogli personali
- Più portafogli (es. Fineco, conto titoli, obbligazioni), inserimento manuale di acquisti e vendite
- Valore attuale, guadagno o perdita, allocazione per tipo di titolo, settore e valuta
- Obbligazioni: cedole, scadenze, rendimento a scadenza
- Stime: proiezione con rendimento atteso, versamenti periodici e scenari prudente, medio, ottimista
- Fatto: prezzi gratuiti da Yahoo Finance con prezzo manuale di riserva

## Passo 5: budget familiare
- Entrate e spese per categoria, spese ricorrenti, conti
- Bilancio mensile e annuale, grafici per categoria, confronto con l'anno precedente
- Budget per categoria con avviso quando si sfora
- Importazione da file CSV dell'estratto conto ed esportazione in Excel

## Passo 6: mail, calendario e rifiniture (fatto il 10 dicembre, salvo prova d'uso)
- Gmail (lettura) e Google Calendar con "Collega Google" (guida: `docs/collega-google.md`)
- Calendario Apple: link iscrivibile (hub → Apple) e lettura di calendari iCal pubblici
- Centro notifiche: scadenze e incassi (anche ricorrenti), cedole, nuovi video e podcast
- Promemoria su spese ed entrate future del budget
- Meteo (Open-Meteo, gratis)
- Lettore notizie interno con traduzione e aggiornamento automatico dei feed
- Configurazione guidata al primo accesso, facoltativa
- Da fare: avvisi su prezzi oltre soglia; prova d'uso insieme a lui e ritocchi

## Limiti noti
- Fineco non offre un'API pubblica: solo link rapidi e watchlist, l'operatività resta su Fineco
- Alcuni siti (es. Investing) non permettono di riprendere gli articoli: titoli e link o fonti alternative con feed aperti

## Informazioni ancora da raccogliere
- Elenco siti di notizie, canali YouTube e podcast Spotify preferiti
- Titoli e obbligazioni da mettere in watchlist
