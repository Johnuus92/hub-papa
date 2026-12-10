# Lista della spesa, persone taggate e spedizioni

## Attivazione

In Supabase › **SQL Editor** riesegui tutto `supabase/schema.sql`.
Crea le tabelle `hub_shared`, `hub_lists` e `hub_list_items`, e le aggiunge al tempo reale.

## Lista della spesa (`/spesa`)

- Si scrive anche più roba insieme: «latte, 6 uova, 2 kg patate».
- Gli articoli si ordinano da soli per reparto.
- Si aggiunge anche da Ctrl+K: «compra caffè, pane».
- **Condividi:** chi crea la lista sceglie gli altri utenti dell'hub che la vedono e la modificano. Le modifiche arrivano subito.
- Pulsante **WhatsApp** per mandare la lista a chi non usa l'hub.
- Senza accesso Google la lista resta solo su quel computer.

## Taggare altri utenti

Si può scegliere «Con chi» in diversi punti:

- nel dettaglio di un'attività;
- nel nuovo evento del calendario;
- nelle scadenze e nei promemoria;
- in Ctrl+K, scrivendo `@nome` (es. «evento venerdì 20:00 cena @luca»).

Le persone taggate vedono l'evento nel loro calendario, in «Oggi» e tra gli avvisi, con la scritta «Con …».
Se è collegato Google Calendar, l'evento finisce anche nel loro calendario Google «Hub personale».
Chi tagga resta il proprietario: se cambia o toglie l'evento, cambia per tutti.

## Spedizioni (`/spedizioni`)

Con Gmail collegato, l'hub cerca le email degli ultimi 40 giorni su spedizioni, tracciamenti e consegne.
Riconosce i numeri di tracciamento di BRT, GLS, SDA, Poste, DHL, UPS, FedEx, TNT, InPost e Amazon.
Unisce le email dello stesso pacco e mostra lo stato: ordinato, spedito, in consegna oggi, pronto per il ritiro, consegnato.

Lo stato al minuto si vede sul sito del corriere (pulsante «Segui la spedizione»).
Le API di tracciamento dei corrieri sono a pagamento o riservate alle aziende, quindi niente costi.
In «Oggi» compare un avviso quando un pacco è in consegna o da ritirare.
