# Collegare Gmail e Google Calendar (gratuito)

Serve una volta sola, circa 10 minuti, **dopo** aver attivato l'accesso con Google (`docs/accesso-google.md`). Senza questi passi l'hub funziona lo stesso: Posta e Google Calendar mostrano solo il pulsante "Collega Google" disattivato, mentre notifiche, scadenze e il calendario per Apple funzionano comunque.

## 1. Google Cloud: attivare le API

Nello stesso progetto Google Cloud usato per l'accesso:

1. **API e servizi › Libreria**: cerca e **Abilita** **Gmail API**, **Google Calendar API**, **Google Tasks API** e **YouTube Data API v3** (quest'ultima per importare le iscrizioni YouTube; quota gratuita, l'hub usa 1 unità ogni 50 canali).
2. **API e servizi › Schermata consenso OAuth › Accesso ai dati** (o "Ambiti"): **Aggiungi ambiti** e scegli
   - `.../auth/gmail.readonly` (leggere la posta)
   - `.../auth/calendar` (leggere e scrivere il calendario)
   - `.../auth/tasks` (le attività dell'hub nella lista «Hub personale» di Google Tasks)
   - `.../auth/youtube.readonly` (leggere le iscrizioni YouTube)
3. Lascia l'app **In produzione** (non "Test"): in modalità Test Google scollega tutto dopo 7 giorni.

L'app non verrà verificata da Google (la verifica per Gmail è a pagamento). Per uso personale va bene: al collegamento Google mostra l'avviso "Google non ha verificato questa app". Si preme **Avanzate › Vai a Hub (non sicura)** e poi si spuntano i permessi. Il limite è di 100 persone, più che sufficiente per la famiglia.

## 2. Indirizzo di ritorno

**API e servizi › Credenziali** › apri l'ID client OAuth già creato › **URI di reindirizzamento autorizzati** › aggiungi:

- `https://<il-tuo-sito>.vercel.app/google/collegato`
- per le prove in locale: `http://localhost:3000/google/collegato`

Salva. L'URI di Supabase già presente resta com'è.

## 3. Supabase: tabelle nuove

**SQL Editor** › New query › incolla di nuovo tutto `supabase/schema.sql` › **Run**. Lo script si può rieseguire senza perdere dati: aggiunge la tabella `google_links` (i collegamenti Google cifrati, ognuno vede solo il suo) e la funzione per il calendario da iscrivere su Apple.

## 4. Vercel: variabili

Progetto › **Settings › Environment Variables**, aggiungi:

| Nome | Valore |
|---|---|
| `GOOGLE_CLIENT_ID` | ID client OAuth (lo stesso inserito in Supabase) |
| `GOOGLE_CLIENT_SECRET` | Client secret |
| `HUB_SECRET` | una frase segreta lunga e casuale, almeno 16 caratteri (per esempio il risultato di `openssl rand -base64 32`). Non cambiarla dopo: i collegamenti esistenti andrebbero rifatti. |

Poi **Deployments › Redeploy**.

## 5. Uso

- **Posta**: premi "Collega Google", accetta i permessi. Vedi la casella, cerchi, apri i messaggi; per rispondere o scrivere si apre Gmail.
- **Calendario**: con Google collegato vedi i tuoi appuntamenti nel calendario dell'hub, puoi aggiungerne di nuovi, e le scadenze, le cedole e i promemoria dell'hub vengono copiati in un calendario Google chiamato "Hub personale" (così arrivano anche gli avvisi di Google sul telefono).
- **Apple (iPhone, Mac)**: Calendario dell'hub › "Apple Calendario e altri" › copia il link e su iPhone vai in **Impostazioni › Calendario › Account › Aggiungi account › Altro › Aggiungi calendario sottoscritto**. Apple non permette la scrittura da siti esterni, quindi è in sola lettura (hub → Apple). Un calendario iCloud condiviso pubblicamente si può invece mostrare nell'hub incollandone il link.

- **Video**: con Google collegato, i canali a cui sei iscritto su YouTube vengono aggiunti da soli (la prima volta e poi una volta al giorno, solo i nuovi). Un canale tolto a mano non torna più. YouTube si collega a parte con **Collega YouTube** nella pagina Video, perché Google non accetta il permesso di Drive e quello di YouTube nella stessa richiesta.

Ogni utente collega il proprio account Google: i dati non si mescolano.

## Attività → Google Tasks (dal 16 dic 2026)

Le attività dell'hub non vanno più nel calendario (lì restano solo gli eventi): finiscono nella lista **Hub personale** di Google Tasks, nei due sensi (spunte e attività nuove scritte nel telefono tornano nell'hub ogni 5 minuti). Google Tasks tiene solo il giorno: ora, luogo e note sono nelle note. Le abitudini restano nell'hub.
Chi aveva già collegato Google deve **ricollegarlo** una volta (avviso in Impostazioni › Account Google). Finché non lo fa, le attività restano nel calendario Google come prima.
Per Apple: Promemoria via Comando, istruzioni in Impostazioni › Sincronizzazione (link `/api/promemoria?t=…`).
