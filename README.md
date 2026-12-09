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

## Aggiungere un riquadro

1. Crea un componente in `src/modules/` (es. `Meteo.tsx`).
2. Registralo in `src/modules/registry.ts`.

Comparirà in **Personalizza**, nascosto finché non lo attivi.

## Salvataggio e Supabase (facoltativo)

Senza configurazione tutto resta salvato nel browser. Per sincronizzare tra dispositivi:

1. Crea un progetto su Supabase ed esegui `supabase/schema.sql` nell'editor SQL.
2. In Authentication, abilita l'accesso via email e aggiungi l'indirizzo del sito tra gli URL di redirect.
3. Imposta `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (vedi `.env.example`) in locale e su Vercel.

## Pubblicazione su Vercel

Importa il repository da vercel.com/new: Next.js viene riconosciuto in automatico.
