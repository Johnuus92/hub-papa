# Google Drive, timer, calcolatrice, eventi

## Sincronizzazione su Google Drive (gratis)

L'hub può tenere una cartella **«Hub personale»** sul Drive con:
`Calendario.md`, `Attività.md`, `Note.md`, `Lista della spesa.md` (leggibili) e `hub-backup.json` (backup completo, ripristinabile).

Si attiva da **Impostazioni › Sincronizzazione**. Il permesso richiesto è `drive.file`: l'hub vede **solo** i file che crea lui.

Da fare **una volta** nella Google Cloud Console (stesso progetto di «Collega Google»):

1. *API e servizi › Libreria* → cerca **Google Drive API** → **Abilita**.
2. *Schermata di consenso OAuth › Accesso ai dati* → **Aggiungi ambiti** → `.../auth/drive.file`.
3. Nell'hub: Impostazioni › Sincronizzazione › **Autorizza Google Drive** (Google chiede di nuovo il consenso).

### iCloud
Apple non offre API gratuite per scrivere in iCloud da un sito. Rimedi:
- **Calendario**: abbonamento `.ics` in Apple Calendario (Calendario › «Crea indirizzo calendario»): si aggiorna da solo anche su iPhone. Ora include ora di fine, giorni multipli e luogo.
- **Il resto**: Impostazioni › Sincronizzazione › «Scarica…» e salvare il file in iCloud Drive.

## Barra «Cerca o crea» (Ctrl+K)
Le parti riconosciute vengono colorate mentre si scrive e **non** finiscono nel titolo:
- tipo: `attività`, `evento`, `nota`, `compra`, `spesa`, `entrata`, `scadenza`
- quando: `oggi`, `domani`, `venerdì`, `lunedì 14`, `il 15`, `12/1`, `3 gennaio`, `tra 2 settimane`, `ieri`
- fine: `dal 27 al 30 dicembre`, `fino a venerdì`, `dalle 20 alle 23`, `10-11:30`, `per 2 ore`, `fino alle 18`
- dove: `in via Roma 5, Milano`, `presso …`, `luogo: …`, `📍 …`
- chi: `@nome` (scrivendo `@` compaiono le persone taggabili)

Dopo la creazione si apre il dettaglio (evento, attività, nota, lista).

## Eventi
Dettaglio evento (`/calendario?evento=…`): modifica di tutto, ora e data di fine, luogo con suggerimenti
(Photon / OpenStreetMap, gratis) e mappa, link «Apri in Google Maps / Apple Mappe», **Elimina** (per gli eventi
che si ripetono: solo quel giorno o tutti). Anche gli eventi di Google Calendar si possono eliminare dal calendario
(con conferma).

## Calcolatrice e timer
Dalla barra laterale, dalle icone in alto o da Ctrl+K: si aprono sopra la pagina.
- Calcolatrice: copia del risultato (formato 1234,56), numeri salvati con nota, ultimi calcoli.
- Timer: conto alla rovescia, **pomodoro** (25/5/15, pausa lunga ogni 4, avvio automatico), cronometro con giri.
  Continua anche cambiando pagina; avviso con suono e notifica del browser.

## Giochi (dall'11 dicembre 2026)
- Parola: parole meno comuni, 6 lettere da giovedì a domenica, le lettere scoperte vanno riusate.
- Cruciverba: definizioni di cultura generale, da 10 parole (lunedì) a 16 (domenica).
- Foto: miniature Wikimedia in misura standard (1280 px); se il server non la ottiene la chiede il browser.
