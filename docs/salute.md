# Sezione Salute

La pagina **Salute** (sito `/salute` e app iPhone) mette insieme i dati di quattro fonti. Ogni persona della famiglia vede solo i propri.

| Fonte | Come arriva all'hub | Costo |
| --- | --- | --- |
| Apple Salute (iPhone) | Comando Rapido «Hub Salute» che manda gli ultimi 7 giorni a `/api/salute/ricevi` | gratis |
| Android (Health Connect) | App nostra «Hub Salute» (cartella `android/`), invio automatico ogni 3 ore | gratis |
| Whoop | API ufficiale (OAuth), letta dal server quando si apre la pagina | gratis (fino a 10 persone senza approvazione) |
| Garmin | Personal API ufficiale con la chiave che ognuno crea in Garmin Connect | gratis |

## Cosa fare una volta sola (Pierluigi)

### 1. Database
Supabase › **SQL Editor** › incolla tutto `supabase/salute.sql` › **Run**. Si può rieseguire senza perdere dati. Crea `health_samples`, `health_links`, `health_codes` e le funzioni `health_*`.

### 2. Whoop
1. Vai su https://developer-dashboard.whoop.com e accedi con il tuo account Whoop.
2. Crea un **Team** (se non c'è) e poi **Create App**: nome «Hub personale», scope: tutti i `read:*` e `offline`.
3. **Redirect URL**: `https://hub-papa.vercel.app/api/salute/whoop/ritorno`
4. Copia **Client ID** e **Client Secret** e mettili su Vercel nel progetto del sito (`hub-papa`) come `WHOOP_CLIENT_ID` e `WHOOP_CLIENT_SECRET` (serve anche `HUB_SECRET`, già impostato per Google). Poi Redeploy.

Whoop permette 10 persone collegate senza chiedere l'approvazione dell'app: per la famiglia basta.

### 3. Comando Rapido per iPhone (consigliato)
Va preparato una volta sola sul tuo iPhone e poi condiviso: i passi sono nella pagina Salute › Dispositivi › iPhone › «come prepararlo» (testo in `src/lib/health-guide.ts`, `APPLE_BUILD_STEPS`).
Alla fine: Condividi › **Copia link iCloud** e mettilo su Vercel come `NEXT_PUBLIC_SALUTE_COMANDO_URL` **in entrambi i progetti** (`hub-papa` e `hub-papa-mobile`), poi Redeploy. Da quel momento gli altri vedono il pulsante «Aggiungi il comando» e bastano 4 tocchi.

Ogni riga mandata dal comando è `Tipo|Data di inizio|Data di fine|Valore|Unità`. I nomi dei tipi (italiano o inglese) sono riconosciuti in `src/lib/health.ts` (`APPLE_TYPES`); quelli sconosciuti compaiono sotto la scheda iPhone come «Tipi non riconosciuti».

### 4. App Android
La compila GitHub da solo (`.github/workflows/android-salute.yml`) a ogni modifica di `android/` su `main` e la pubblica nelle Release: il link `https://github.com/Johnuus92/hub-papa/releases/latest/download/hub-salute.apk` porta sempre all'ultima versione.

Facoltativo: per una firma solo tua, crea una chiave (`keytool -genkeypair -keystore hub.jks -alias hub ...`) e mettila nei Secrets del repository come `HUB_KEYSTORE_B64` (il file in base64) e `HUB_KEYSTORE_PASSWORD`. Senza, si usa la chiave `android/app/hub-salute-pubblica.jks`, sempre uguale, così gli aggiornamenti si installano sopra. Se cambi chiave dopo, l'app va disinstallata e reinstallata una volta.

### 5. Garmin
Niente da configurare: ognuno crea la sua chiave in Garmin Connect (Impostazioni › Personal API) e la incolla nella pagina Salute.

## Come funziona
- Whoop e Garmin si aggiornano quando qualcuno apre la pagina Salute (al massimo ogni 30 minuti, o subito con «Aggiorna»). Il primo collegamento legge l'ultimo mese.
- Quando più dispositivi misurano la stessa cosa, la pagina sceglie da sola (per esempio sonno da Whoop, passi da Garmin); accanto a ogni misura si può scegliere la fonte preferita.
- Le chiavi di Whoop e Garmin sono cifrate con `HUB_SECRET`; il codice personale dei telefoni è salvato solo come impronta (sha256).
