# Configurazione guidata e fumetti

## Primo accesso
La configurazione guidata (src/components/Onboarding.tsx) porta passo passo: nome e testo grande, installazione come app, avvisi, Google, meteo, notizie, radio, squadre, video, mercati, siti, scadenze, lavoro, sezioni.
Per notizie, radio e squadre mostra le scelte più conosciute da toccare (src/components/onboarding/Popular.tsx); il resto è in «Altro…» richiudibile.
Alla fine: «Fammi fare il giro» avvia i fumetti di benvenuto.

## Fumetti
- Elenco unico: `src/lib/tour.ts` (TOURS = giri per pagina, TIPS = fumetti).
- Motore: `src/components/tour/Tour.tsx` (illumina l'elemento, fumetto con frecce, tasti ← → Invio Esc).
- Partono da soli la prima volta che si apre una sezione; si rivedono da Impostazioni › Guida e suggerimenti.

## Regola per le nuove funzioni
Ogni nuova funzione visibile deve avere un fumetto in `src/lib/tour.ts`:
1. metti `data-tour="nome"` sull'elemento;
2. aggiungi `t("giro", "id", dt("nome"), "Titolo", "Una o due frasi semplici", "AAAA-MM-GG")` con la data di oggi;
3. chi usa già l'hub vedrà il pallino «Novità» accanto alla sezione nel menu e il fumetto alla prossima apertura.
