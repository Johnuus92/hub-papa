# iCloud: calendario automatico e backup in iCloud Drive

Apple non ha API gratuite per Note, Promemoria e iCloud Drive. Restano due strade gratuite e automatiche.

## 1. Calendario iCloud nei due sensi (CalDAV)
Impostazioni › Sincronizzazione › iCloud.
1. Su https://account.apple.com › Accesso e sicurezza › **Password specifiche per le app** › «+» (nome «Hub»).
2. Nell'hub inserisci Apple ID e la password per le app (xxxx-xxxx-xxxx-xxxx) › **Collega iCloud**.

Cosa succede:
- l'hub crea (o riusa) il calendario **«Hub personale»** su iCloud e ci copia eventi, scadenze, ferie e permessi (i turni solo se scelto in Lavoro); si aggiorna da solo pochi secondi dopo ogni modifica.
- i calendari di iPhone/Mac scelti nell'elenco compaiono nel calendario dell'hub.
- le festività non vengono copiate: iPhone ha già il suo calendario delle festività.

Requisiti sul server: `HUB_SECRET` (lo stesso di «Collega Google»), perché la password per le app è salvata cifrata nella tabella `icloud_links`.
Per revocare: «Scollega» nell'hub e/o elimina la password per le app da account.apple.com.

## 2. Backup giornaliero in iCloud Drive (Comandi)
Impostazioni › Sincronizzazione › iCloud › **Crea il link personale**. Il link restituisce uno ZIP con
Calendario.md, Attività.md, Note.md, Lista della spesa.md, Le mie pagine.md e hub-backup.json (`?f=json` solo il backup).

Su iPhone, app Comandi › Automazione › «+» › Ora del giorno › Ogni giorno › Esegui immediatamente › Nuovo comando vuoto:
1. **Ottieni contenuti dell'URL** (il link)
2. **Estrai archivio**
3. **Salva file** › iCloud Drive/Hub personale, «Chiedi dove salvare» spento, «Sovrascrivi se il file esiste» acceso.

Il link è segreto: si può rigenerare o disattivare dalle impostazioni.

## Festività
Impostazioni › Scadenze e festività: festività italiane (con Pasqua, Pasquetta, San Francesco dal 2026 e santo patrono facoltativo) nel calendario e negli avvisi, con anticipo a scelta e segnalazione dei ponti.
