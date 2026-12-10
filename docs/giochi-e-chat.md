# Giochi del giorno e chat

## Attivazione (una volta sola)

Le classifiche e la chat usano Supabase, gratis.
In Supabase › **SQL Editor** incolla ed esegui di nuovo tutto `supabase/schema.sql`: si può rieseguire senza perdere dati.
Crea le tabelle `game_scores`, `hub_profiles`, `chat_messages` e attiva i messaggi in tempo reale.

Se in Supabase **Database › Publications** la tabella `chat_messages` non risulta in `supabase_realtime`, attivala lì.

## Giochi

Ogni giorno (mezzanotte, ora italiana) escono cinque partite nuove, uguali per tutti:

- **Parola del giorno**: 5 lettere, 6 tentativi.
- **Sudoku**: facile lunedì e martedì, medio mercoledì e giovedì, difficile da venerdì a domenica.
- **Mini cruciverba**: definizioni in italiano.
- **Indovina il luogo**: foto principale della voce di Wikipedia, sfocata.
- **Indovina la canzone**: anteprima di 30 secondi dalla ricerca pubblica di iTunes.

Le foto e le canzoni passano dal server dell'hub, così il nome del file non svela la risposta.

Ogni gioco vale da 0 a 6 punti.
La classifica settimanale (da lunedì a domenica) somma i punti di tutti gli utenti dell'hub.
Chi non vuole comparire toglie la spunta «Partecipa alle classifiche» nella pagina Giochi.

Le liste (parole, definizioni, luoghi, canzoni) sono in `src/lib/games/`: si possono allungare liberamente.

## Chat

- **Nell'hub**: chat di gruppo «Tutti» e messaggi privati tra gli utenti dell'hub, in tempo reale.
- **WhatsApp**: WhatsApp non offre un'API gratuita per gli account personali.
  L'hub salva i contatti preferiti e apre WhatsApp Web, o l'app sul computer, già sulla chat giusta, anche con il messaggio precompilato.
  Dai giochi c'è il pulsante «Condividi su WhatsApp».
