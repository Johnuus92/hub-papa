# Hub personale

Pagina iniziale unica per finanza, notizie, media e strumenti quotidiani, in italiano e a riquadri modulari.

Il piano completo è in [docs/piano.md](docs/piano.md).

## Avvio in locale

```bash
npm install
npm run dev
```

Apri http://localhost:3000.

## Riquadri disponibili (passo 1)

- **Oggi e mercati**: data, ora e stato aperto/chiuso di Milano, Francoforte, Londra, New York, Tokyo
- **Ricerca**: web, notizie, Investing, Yahoo Finance, YouTube
- **Siti preferiti**: link rapidi modificabili e riordinabili
- **Promemoria**: con data, ora e notifica del browser
- **Calcolatrice**: espressioni, percentuali, potenze, cronologia
- **Appunti**: note salvate in automatico
- **Budget del mese**: riepilogo e avvisi, con la pagina completa **Budget familiare** (movimenti, categorie con limiti, bilancio mensile e annuale, import ed export CSV)

Tutto si personalizza dal pulsante **Personalizza**: riquadri visibili, ordine, larghezza, dimensione del testo, tema chiaro o scuro, motore di ricerca, backup.

## Notizie, video e podcast (passo 2)

- **Notizie** (`/notizie`): fonti aggiunte da lui incollando l'indirizzo del sito (il feed RSS viene trovato da solo), traduzione in italiano, ordinamento "per te" che impara da clic, salvataggi e "Non mi interessa", articoli salvati.
- **Video e podcast** (`/media`): canali YouTube (link o @nome), podcast cercati per nome, link Spotify. Le novità dall'ultima visita sono evidenziate e arrivano notifiche del browser.
- **Lettore fisso** in basso a destra in tutte le pagine: video YouTube, Spotify e podcast con velocità regolabile. Continua a suonare mentre si naviga nell'hub.

Variabili facoltative (vedi `.env.example`): `DEEPL_API_KEY` per la traduzione, `YOUTUBE_API_KEY` per un caricamento dei video più affidabile.

## Borsa e analisi tecnica (passo 3, prima parte)

- **Borsa** (`/borsa`): grafico avanzato TradingView in italiano con 10 tipi di grafico, intervalli da 1 minuto a 1 mese, gruppi di indicatori pronti, strumenti di disegno, ricerca titoli, watchlist personale e confronto fino a 3 titoli.
- Riquadro **Mercati** in home: prezzi in scorrimento della watchlist.

## Portafogli (passo 4)

- **Portafogli** (`/portafogli`): più portafogli, acquisti e vendite con commissioni, costo medio ponderato, guadagno realizzato e latente, variazione del giorno, ripartizione per tipo e valuta.
- Prezzi automatici gratuiti da Yahoo Finance (azioni ed ETF di Milano con suffisso `.MI`, USA, cambi). Quando un prezzo non è disponibile, per esempio per un BTP, si inserisce a mano nella tabella.
- Obbligazioni: rendimento a scadenza calcolato dal prezzo, calendario cedole dei prossimi 12 mesi.
- Stime: proiezione con versamento mensile, inflazione e tre scenari modificabili.

## Notifiche, calendario, posta e meteo

- **Notifiche** (campanella): scadenze inserite a mano (anche ricorrenti), incassi, cedole dei titoli in portafoglio, nuovi video e podcast. Avvisi nel browser anche a scheda aperta.
- **Budget**: per una spesa o entrata futura si può chiedere un promemoria qualche giorno prima.
- **Calendario**: unisce scadenze, movimenti futuri, cedole e promemoria; mostra Google Calendar se collegato e qualsiasi calendario iCal (anche iCloud pubblico); offre un link da iscrivere su Apple Calendario.
- **Posta**: Gmail in sola lettura tramite "Collega Google". Guida: `docs/collega-google.md`.
- **Meteo**: Open-Meteo, gratuito e senza chiave.

## Lettore notizie e configurazione guidata

- Le notizie si aprono dentro l'hub (`/notizie/leggi`): il testo viene estratto dalla pagina, tradotto se serve, senza pubblicità. Se un sito lo impedisce si apre l'originale.
- Le notizie si aggiornano da sole (ogni 5 minuti di default, scelta nella pagina Notizie).
- Al primo accesso parte una configurazione guidata facoltativa (nome, testo, meteo, fonti, canali, mercati, riquadri). Si può rifare da "Personalizza".

## Aggiungere un riquadro

1. Crea un componente in `src/modules/` (es. `Meteo.tsx`).
2. Registralo in `src/modules/registry.ts`.

Comparirà in **Personalizza**, nascosto finché non lo attivi.

## Accesso con Google e più utenti

Con Supabase configurato il sito chiede l'accesso con Google e ogni utente ha i propri dati, salvati nel suo account. Senza configurazione tutto resta nel browser, senza accesso.

Guida passo passo: [docs/accesso-google.md](docs/accesso-google.md).

## Pubblicazione su Vercel

Importa il repository da vercel.com/new: Next.js viene riconosciuto in automatico.
