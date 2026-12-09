# Attivare l'accesso con Google (gratuito)

Serve una volta sola, circa 15 minuti. Senza queste impostazioni l'hub funziona lo stesso, ma senza accesso e con i dati salvati solo nel browser.

## 1. Supabase: database e utenti

1. Crea un account su https://supabase.com (piano Free) e poi un nuovo progetto. Annota la password del database.
2. **SQL Editor** › New query: incolla il contenuto di `supabase/schema.sql` e premi **Run**. Crea la tabella dove ogni utente salva i propri dati, e ognuno vede solo i suoi.
3. **Project Settings › API**: copia il **Project URL** e la chiave pubblica (**anon** oppure **publishable**). Servono al punto 4.

## 2. Google: credenziali di accesso

1. Apri https://console.cloud.google.com e crea un progetto, per esempio "Hub".
2. **API e servizi › Schermata consenso OAuth**: scegli tipo **Esterno**, inserisci il nome dell'app e la tua email, poi pubblica l'app ("In produzione"), così può entrare chiunque abbia un account Google.
3. **API e servizi › Credenziali › Crea credenziali › ID client OAuth**, tipo **Applicazione web**.
   - In **URI di reindirizzamento autorizzati** aggiungi: `https://<IL-TUO-PROGETTO>.supabase.co/auth/v1/callback`. È il Project URL di Supabase con `/auth/v1/callback` in fondo.
4. Copia **ID client** e **Client secret**.

## 3. Collegare Google a Supabase

1. In Supabase vai su **Authentication › Sign In / Providers › Google**, attivalo e incolla ID client e Client secret. Salva.
2. **Authentication › URL Configuration**:
   - **Site URL**: l'indirizzo Vercel, per esempio `https://hub-papa-xxxx.vercel.app`
   - **Redirect URLs**: aggiungi `https://hub-papa-xxxx.vercel.app/**` e, per le prove in locale, `http://localhost:3000/**`

## 4. Vercel

1. Progetto `hub-papa` › **Settings › Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = chiave anon o publishable
2. **Deployments › ⋯ › Redeploy**.

Da quel momento il sito chiede l'accesso con Google. Ogni persona ha i propri portafogli, budget, notizie e impostazioni. I dati usati prima senza account vengono portati nel primo account che entra da quel browser.

## Note

- I progetti Supabase gratuiti vanno in pausa dopo una settimana senza nessun uso. Con l'uso quotidiano non succede; se capita, basta riattivarlo dalla dashboard.
- Con l'accesso attivo, i servizi interni dell'hub (notizie, prezzi, traduzioni) rispondono solo agli utenti connessi.
