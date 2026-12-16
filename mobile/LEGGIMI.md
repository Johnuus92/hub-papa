# Hub per iPhone (cartella `mobile/`)

Versione per telefono dell'hub, con codice separato dal sito per computer (`src/`), che **non viene modificato**.
Stesse funzioni e stessi dati (stesso Supabase, stesse API `/api/*` del sito), interfaccia secondo le linee guida Apple:
barra delle schede in basso, titoli grandi, ritorno indietro trascinando dal bordo sinistro, righe da scorrere
(elimina / fatto / preferiti), menu a pressione prolungata, fogli che si chiudono trascinando in giù, lettore musicale in stile Musica.

È un'app web installabile (PWA): **gratis**, niente App Store (che costerebbe 99 €/anno).

## Come è fatta

- `app/[[...path]]/page.tsx` apre un'unica app (`src/MobileApp.tsx`) con navigazione iOS propria (`src/nav/`).
- `@m/*` = codice del telefono (`mobile/src`), `@/*` = logica e dati del sito (`../src`), riusati senza modificarli.
- Le chiamate `/api/*` e `/pieces/*` passano al sito (`HUB_WEB_URL`, predefinito https://hub-papa.vercel.app) con i rewrite di `next.config.ts`.
- Unica modifica fuori da `mobile/`: `tsconfig.json` della radice esclude la cartella `mobile` (il controllo dei tipi del sito non la legge).

## Pubblicarla su Vercel (una volta)

1. vercel.com › Add New › Project › importa `Johnuus92/hub-papa` una seconda volta.
2. Nome progetto: `hub-papa-mobile`. **Root Directory: `mobile`** (lasciare attivo «Include files outside the root directory»).
3. Variabili d'ambiente (le stesse del sito):
   - `NEXT_PUBLIC_SUPABASE_URL` = https://uzdtmmutdlkvrzmjkygp.supabase.co
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = la stessa chiave del progetto del sito
   - `HUB_WEB_URL` = https://hub-papa.vercel.app
4. Supabase › Authentication › URL Configuration › Redirect URLs: aggiungere `https://hub-papa-mobile.vercel.app/**`
   (serve per l'accesso con Google dal telefono).

I collegamenti a Gmail, Google Calendar, Drive e iCloud si fanno dal sito sul computer: valgono subito anche sul telefono.

## Provarla in locale

```
npm ci            # nella radice del repository
cd mobile && npx next dev -p 3001
```
