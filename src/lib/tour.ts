import type { HubState } from "./types";

/**
 * GUIDA A FUMETTI — elenco unico dei suggerimenti.
 *
 * Ogni volta che si aggiunge una funzione all'hub, aggiungere qui il suo fumetto
 * (con `since` = data di oggi): chi usa già l'hub lo vedrà come «Novità» la prossima
 * volta che apre quella sezione, e comparirà il pallino accanto alla voce del menu.
 *
 * - target: selettore CSS dell'elemento da illuminare (meglio un data-tour="…" messo apposta).
 *   Se l'elemento non c'è (sezione vuota, schermo piccolo) il fumetto si salta da solo.
 * - text: parole semplici, seconda persona, una o due frasi. Niente termini tecnici.
 */

export interface Tour {
  id: string;
  label: string;
  /** pagina in cui parte da solo (la prima volta che la si apre); senza path parte all'inizio */
  path?: string;
  /** voce del menu da cui dipende: se è nascosta il giro non parte */
  nav?: string;
}
export interface Tip {
  id: string;
  tour: string;
  target: string;
  title: string;
  text: string;
  since: string; // YYYY-MM-DD in cui il fumetto è stato aggiunto
}

const dt = (x: string) => `[data-tour="${x}"]`;
const BASE = "2026-12-16";

export const TOURS: Tour[] = [
  { id: "benvenuto", label: "Benvenuto" },
  { id: "oggi", label: "Oggi", path: "/" },
  { id: "attivita", label: "Attività", path: "/attivita", nav: "/attivita" },
  { id: "abitudini", label: "Abitudini", path: "/abitudini", nav: "/abitudini" },
  { id: "calendario", label: "Calendario", path: "/calendario", nav: "/calendario" },
  { id: "note", label: "Note", path: "/note", nav: "/note" },
  { id: "andamento", label: "Andamento", path: "/andamento", nav: "/andamento" },
  { id: "borsa", label: "Borsa", path: "/borsa", nav: "/borsa" },
  { id: "portafogli", label: "Portafogli", path: "/portafogli", nav: "/portafogli" },
  { id: "budget", label: "Budget", path: "/budget", nav: "/budget" },
  { id: "notizie", label: "Notizie", path: "/notizie", nav: "/notizie" },
  { id: "sport", label: "Sport", path: "/sport", nav: "/sport" },
  { id: "partita", label: "Partita", path: "/sport/partita", nav: "/sport" },
  { id: "video", label: "Video", path: "/video", nav: "/video" },
  { id: "ascolta", label: "Audio", path: "/ascolta", nav: "/ascolta" },
  { id: "radio", label: "Radio", path: "/radio", nav: "/radio" },
  { id: "spesa", label: "Lista della spesa", path: "/spesa", nav: "/spesa" },
  { id: "spedizioni", label: "Spedizioni", path: "/spedizioni", nav: "/spedizioni" },
  { id: "salute", label: "Salute", path: "/salute", nav: "/salute" },
  { id: "notifiche", label: "Notifiche", path: "/notifiche", nav: "/notifiche" },
  { id: "giochi", label: "Giochi", path: "/giochi", nav: "/giochi" },
  { id: "scacchi", label: "Scacchi", path: "/giochi/scacchi", nav: "/giochi" },
  { id: "chat", label: "Chat", path: "/chat", nav: "/chat" },
  { id: "posta", label: "Posta", path: "/posta", nav: "/posta" },
  { id: "lavoro", label: "Ferie e permessi", path: "/lavoro", nav: "/lavoro" },
  { id: "impostazioni", label: "Impostazioni", path: "/impostazioni" },
];

const t = (tour: string, id: string, target: string, title: string, text: string, since = BASE): Tip => ({ id: `${tour}.${id}`, tour, target, title, text, since });

export const TIPS: Tip[] = [
  // ——— Benvenuto: la cornice dell'hub ———
  t("benvenuto", "menu", 'aside[aria-label="Sezioni"]', "Il menu", "Qui a sinistra trovi tutte le sezioni dell'hub. Clicca su una voce per aprirla."),
  t("benvenuto", "cerca", '[aria-label="Cerca o crea qualsiasi cosa"]', "Cerca o crea qualsiasi cosa", "Clicca qui (o premi Ctrl e K insieme) e scrivi: «dentista domani alle 10» crea un appuntamento, «spesa 25 benzina» registra una spesa, «Juventus» la trova."),
  t("benvenuto", "nascondi", '[aria-label="Mostra o nascondi il menu"]', "Più spazio", "Questo pulsante nasconde il menu per avere la pagina più larga. Ricliccalo per farlo tornare."),
  t("benvenuto", "temi", '[aria-label^="Menu di"]', "Scegli i colori", "Novità: cliccando sul tuo nome trovi 12 temi tra chiari e scuri (c'è anche «Alto contrasto», il più facile da leggere). Si cambiano con un clic, anche dalle Impostazioni.", "2026-12-18"),
  t("benvenuto", "timer", '[title="Timer e pomodoro"]', "Timer e pomodoro", "Un timer per la pasta, un cronometro, o il «pomodoro» per concentrarti 25 minuti con una pausa dopo."),
  t("benvenuto", "calc", 'header [aria-label="Calcolatrice"]', "Calcolatrice", "Una calcolatrice sempre a portata di mano, sopra qualsiasi pagina."),
  t("benvenuto", "utente", '[aria-label^="Menu di "]', "Il tuo profilo", "Da qui cambi la foto, apri le impostazioni o esci."),
  t("benvenuto", "notifiche", 'aside a[href="/notifiche"]', "Avvisi e scadenze", "Il numerino rosso ti dice quante cose richiedono attenzione: scadenze, cedole, nuove puntate."),
  t("benvenuto", "impostazioni", 'aside a[href="/impostazioni"]', "Impostazioni", "Tutto si può cambiare da qui: testo più grande, colori, sezioni da mostrare. Qui c'è anche la «Guida» per rivedere questi fumetti."),

  // ——— Oggi ———
  t("oggi", "giorni", dt("giorni"), "I tuoi giorni", "Clicca un giorno per vedere cosa c'è. Il puntino sotto la data vuol dire che quel giorno hai qualcosa in programma."),
  t("oggi", "riassunto", dt("riassunto"), "Il riassunto della giornata", "Ogni mattina ti racconto la giornata: appuntamenti, attività, partite e pacchi in arrivo. Con «Scrivi con l'IA» lo scrivo in modo più discorsivo."),
  t("oggi", "notizie", dt("notizie-giorno"), "Le notizie del giorno", "I fatti principali di oggi in poche righe. Clicca su «Mostra tutte» per l'elenco completo, su una notizia per leggerla."),
  t("oggi", "carico", dt("carico"), "Quanto tempo chiedono le attività", "L'anello si riempie man mano che completi le attività di oggi. Ogni barretta è un'attività, lunga quanto l'impegno che richiede."),
  t("oggi", "attivita", dt("attivita-oggi"), "Le cose da fare", "Scrivi qui e premi Invio per aggiungere un'attività. Clicca il cerchietto per segnarla come fatta."),
  t("oggi", "riquadri", dt("personalizza"), "I tuoi riquadri", "Più in basso ci sono i riquadri: mercati, meteo, squadre, radio… Con «Personalizza» scegli quali vedere e in che ordine."),

  // ——— Attività ———
  t("abitudini", "nuova", dt("abitudini-nuova"), "Le tue abitudini", "Novità: scrivi un'abitudine (o tocca un'idea pronta) e scegli i giorni; senza giorni vale tutti i giorni. Poi spuntala ogni giorno nel cerchio: l'hub conta i giorni di fila e ne parla nel riassunto di Oggi.", "2026-12-22"),
  t("abitudini", "griglia", '[aria-label="Le tue abitudini"]', "La settimana a colpo d'occhio", "I quadratini sono gli ultimi 7 giorni: se ti sei dimenticato di spuntare ieri, tocca il quadratino. Clicca il nome per vedere le ultime 12 settimane, cambiare giorni o metterla da parte.", "2026-12-22"),
  t("attivita", "nuova", '[aria-label="Nuova attività"]', "Scrivi come parli", "Prova «pagare il bollo venerdì» o «chiamare il medico domani alle 9»: data e ora le capisco da solo. Più cose insieme? Separale con una virgola."),
  t("attivita", "vista", dt("vista-attivita"), "Lista o colonne", "Puoi vedere le attività in un elenco oppure in colonne: da fare, in corso, fatte."),
  t("attivita", "pomodoro", 'button[aria-label^="Pomodoro su:"]', "Concentrati su un'attività", "Passando col mouse su un'attività compare il timer: avvia un pomodoro e il tempo resta segnato su quell'attività."),
  t("attivita", "telefono", dt("vista-attivita"), "Anche sul telefono", "Le attività arrivano in Google Tasks e, se usi iPhone, in Promemoria. Gli appuntamenti invece vanno nel calendario.", "2026-12-16"),
  t("attivita", "impegno", '[title^="Impegno:"]', "Quanto impegno richiede", "Le tacche indicano se è una cosa rapida o lunga. Le stimo io dal titolo; cliccando l'attività puoi cambiarle."),

  // ——— Calendario ———
  t("calendario", "vista", '[role="tablist"][aria-label="Vista"]', "Mese, settimana o 3 giorni", "Scegli quanto calendario vedere in una volta."),
  t("calendario", "sposta", '[aria-label="Avanti"]', "Avanti e indietro", "Con le frecce ti sposti nel tempo; «Oggi» ti riporta a oggi."),
  t("calendario", "crea", '[aria-label="Cerca o crea qualsiasi cosa"]', "Aggiungere un appuntamento", "Il modo più veloce: scrivi qui sopra, per esempio «cena da Luca venerdì alle 20». Lo trovi subito nel calendario."),

  // ——— Note ———
  t("note", "nuova", "main .btn-primary", "Nuova nota", "Crea una nota. Se scrivi «- » all'inizio di una riga diventa un elenco puntato, e va avanti da solo quando premi Invio."),
  t("note", "condividi", dt("nota-condividi"), "Scrivere insieme", "Novità: con questo pulsante condividi la nota con altri di casa. Potete modificarla insieme e vedi chi la sta guardando.", "2026-12-17"),

  // ——— Andamento ———
  t("andamento", "verdetto", ".insight-hero", "Com'è andata la settimana", "Una frase che riassume la tua settimana, confrontata con quella prima."),
  t("andamento", "costanza", ".cell-pop", "La griglia della costanza", "Ogni quadratino è un giorno: più è colorato, più cose hai fatto. L'obiettivo è non lasciare buchi!"),

  // ——— Borsa ———
  t("borsa", "grafico", '[aria-label="Tipo di grafico"]', "Tipo di grafico", "Candele, linee, barre, Heikin Ashi… scegli come vedere l'andamento."),
  t("borsa", "titoli", '[aria-label="Simbolo"]', "Aggiungi un titolo", "Scrivi il simbolo (per esempio MIL:ENI) per aggiungerlo ai tuoi titoli e vederlo con un clic."),

  // ——— Portafogli ———
  t("portafogli", "crea", '[aria-label="Nome nuovo portafoglio"]', "I tuoi portafogli", "Crea un portafoglio (per esempio «Fineco»), poi inserisci acquisti e vendite: calcolo io valore, guadagni e cedole."),

  // ——— Budget ———
  t("budget", "vista", '[role="tablist"][aria-label="Vista"]', "Mese o anno", "Guarda entrate e spese del mese o di tutto l'anno."),
  t("budget", "calendario", dt("budget-calendario"), "Il calendario dei pagamenti", "Novità: qui vedi giorno per giorno abbonamenti, bollette e rate, e quanto ti costano al mese e all'anno. Tocca un servizio già pronto (Netflix, luce, mutuo…), metti importo e data: ti avviso io prima.", "2026-12-23"),
  t("budget", "abbonamento", 'main [aria-label="Nome"]', "Dai un nome alle spese", "Novità: ogni spesa o entrata può avere un nome, per esempio Netflix o Benzina. Se è già nel calendario dei pagamenti, lo segno pagato da solo.", "2026-12-23"),
  t("budget", "modifica", '[aria-label^="Modifica movimento del"]', "Correggere un movimento", "Novità: con la matita cambi data, categoria, nome, importo o nota di una spesa o di un'entrata già inserita.", "2026-12-23"),
  t("budget", "risparmio", '[aria-label="Tipo di movimento"]', "Segna anche i risparmi", "Novità: accanto a Spesa ed Entrata c'è Risparmio, per investimenti, PAC, fondo pensione e conto deposito. Non contano come spese: vedi a parte quanto metti via.", "2026-12-23"),
  t("budget", "filtri", '[aria-label="Filtra i movimenti"]', "Trovare un movimento", "Novità: cerca per nome, categoria o importo e scegli tipo e periodo. Le entrate sono in verde, le spese in rosso, i risparmi in blu.", "2026-12-23"),
  t("budget", "veloce", '[aria-label="Cerca o crea qualsiasi cosa"]', "Una spesa al volo", "Da qui sopra scrivi «spesa 25 benzina» o «entrata 1500 stipendio» o «risparmio 200 PAC»: la categoria la scelgo io."),

  // ——— Notizie ———
  t("notizie", "schede", 'main [role="tablist"]', "Notizie, salvate e fonti", "Nella scheda «Fonti» scegli i giornali da seguire; le notizie salvate le ritrovi in «Salvate»."),
  t("notizie", "ordine", '[aria-label="Ordine"]', "Prima quelle per te", "Con «Per te» metto in cima le notizie simili a quelle che apri più spesso."),

  // ——— Sport ———
  t("sport", "sport", 'nav[aria-label="Sport"]', "Scegli lo sport", "Calcio, basket, football americano, F1… gli altri sono in «Altri sport»."),
  t("sport", "stella", '[aria-label*="ai preferiti"], [aria-label*="dai preferiti"]', "La stella", "Metti la stella a squadre e campionati che segui: li trovi in cima e nella pagina iniziale, e ti avviso a ogni gol."),
  t("sport", "campanella", '[aria-label*="le notifiche per"]', "La campanella", "Vuoi gli avvisi di una sola partita? Clicca la campanella: inizio, gol e risultato finale."),
  t("sport", "allarga", '[title="Allarga il dettaglio a tutta la pagina"]', "Partita a tutto schermo", "«Allarga» mostra la partita a tutta pagina; «Riduci» torna alle due colonne."),

  // ——— Partita ———
  t("partita", "schede", 'nav[aria-label="Sezioni della partita"]', "Tutto sulla partita", "Formazioni, statistiche, precedenti e classifica: clicca le schede."),
  t("partita", "replay", dt("replay"), "Replay 3D", "Rivedi l'andamento della partita in 3D, con le traiettorie dei gol."),

  // ——— Video ———
  t("video", "iscrizioni", dt("yt-import"), "Le tue iscrizioni YouTube", "Collega YouTube e importo da solo i canali a cui sei iscritto. Ogni giorno aggiungo quelli nuovi."),
  t("video", "cerca", dt("yt-cerca"), "Cerca su YouTube", "Novità: scrivi cosa cerchi e trovi video e canali. Premi «Segui» su un canale per vedere sempre i suoi video qui. I video si guardano nel lettore in basso.", "2026-12-17"),

  // ——— Audio (podcast, audiolibri, Spotify) ———
  t("ascolta", "schede", 'main [role="tablist"]', "Podcast, audiolibri, Spotify", "Scegli cosa ascoltare. Gli audiolibri sono gratuiti e ricordo io dove eri arrivato."),

  // ——— Radio ———
  t("radio", "cerca", '[aria-label="Cerca una radio"]', "Trova una radio", "Cerca per nome, o scegli un genere qui sotto."),
  t("radio", "stella", '[aria-label="Aggiungi alle preferite"], [aria-label="Togli dalle preferite"]', "Le preferite", "Con la stella la radio finisce nella pagina iniziale, con il programma in onda."),

  // ——— Spesa ———
  t("spesa", "articolo", '[aria-label="Nuovo articolo"]', "Aggiungi alla lista", "Scrivi cosa comprare e premi Invio. Puoi scrivere più cose separate da virgola."),
  t("spesa", "bring", dt("spesa-bring"), "Lista su Bring", "Novità: collega la lista all'app Bring. Così la usi dal telefono e con Alexa, e tutto compare anche qui.", "2026-12-16"),
  t("spesa", "condivisa", '[aria-label="Condivisa"]', "Lista condivisa", "Una lista condivisa la vedono e modificano anche gli altri di casa, in tempo reale."),

  // ——— Spedizioni ———
  t("spedizioni", "modifica", '[aria-label="Modifica"]', "Correggere un pacco", "Leggo i pacchi dalle mail di Gmail. Se qualcosa non torna, con la matita correggi negozio, corriere o stato."),

  // ——— Salute ———
  t("salute", "dispositivi", dt("salute-dispositivi"), "Collega i tuoi dispositivi", "Novità: iPhone, Android, Whoop e Garmin in un posto solo. Scegli quello che usi e segui i passi: si fa una volta.", "2026-12-17"),
  t("salute", "schede", dt("salute-schede"), "I numeri di oggi", "Ogni riquadro dice se sei sopra o sotto il solito. Toccalo per vedere l'andamento di settimane e mesi.", "2026-12-17"),

  // ——— Notifiche ———
  t("notifiche", "schede", 'main [role="tablist"]', "Avvisi, scadenze, casa e fisco", "In «Le mie scadenze» aggiungi bollette e pagamenti; in «Casa e fisco» confronti le offerte di luce e gas."),

  // ——— Giochi ———
  t("giochi", "giochi", "main a.card", "Giochi del giorno", "Ogni giorno cinque giochi nuovi: parola, sudoku, cruciverba, foto storiche e canzoni."),
  t("giochi", "scacchi", dt("scacchi"), "Scacchi", "Novità: gli scacchi. Giochi contro il computer o sfidi un familiare dell'hub.", "2026-12-16"),
  t("scacchi", "schede", dt("scacchi-schede"), "Con chi giochi", "Scegli se giocare contro il computer o sfidare un familiare iscritto all'hub.", "2026-12-16"),
  t("scacchi", "pannello", dt("scacchi-pannello"), "Muovere i pezzi", "Tocca un pezzo: i pallini mostrano dove può andare. Qui scegli il livello, annulli una mossa o chiedi un suggerimento.", "2026-12-16"),
  t("scacchi", "rivedi", dt("scacchi-rivedi"), "Rivedere le mosse", "Con le frecce torni indietro e avanti nella partita; «Rivedi la mossa» rifà vedere l'ultima. Puoi anche toccare una mossa nell'elenco.", "2026-12-16"),
  t("giochi", "classifica", '[aria-label="Settimana precedente"]', "La classifica", "Sfida la famiglia: i punti di tutti i giochi della settimana finiscono in classifica."),

  // ——— Chat ———
  t("chat", "messaggio", '[aria-label="Messaggio"]', "Scrivi alla famiglia", "La chat dell'hub arriva subito a chi è collegato. Per WhatsApp aggiungi i contatti a sinistra."),
  t("chat", "online", dt("chat-stato"), "Chi c'è adesso", "Novità: i pallini dicono chi c'è. Verde con la spunta è disponibile, giallo è assente, rosso è occupato (con il trattino: non disturbare), grigio con la X è offline, e sotto il nome leggi quando è passato l'ultima volta. Qui scegli il tuo stato: con «Non disturbare» i messaggi arrivano senza avvisi né suoni.", "2026-12-18"),
  t("chat", "chiama", dt("chat-chiama"), "Chiamate e videochiamate", "Novità: aprendo la chat con una persona, questi pulsanti la chiamano a voce o in video, gratis. Squilla se ha l'hub aperto; altrimenti le arriva un avviso. Dal computer, durante la chiamata, puoi anche condividere lo schermo. La prima volta il browser chiede il permesso per microfono e fotocamera.", "2026-12-18"),

  // ——— Posta ———
  t("posta", "cerca", '[aria-label="Cerca nella posta"]', "La tua posta", "Leggi e cerca le mail di Gmail. Per rispondere si apre Gmail."),
  t("posta", "allegati", "[data-tour=\"allegati\"]", "Allegati", "Novità: gli allegati del messaggio si aprono con un clic. PDF e foto si aprono in una nuova scheda, gli altri file si scaricano. I file molto grandi si aprono in Gmail.", "2026-12-22"),

  // ——— Lavoro ———
  t("lavoro", "giorni", '[aria-label="Cosa segni cliccando sui giorni"]', "Segna ferie e permessi", "Scegli cosa segnare e clicca i giorni nel calendario. Tieni premuto Maiusc per segnare un periodo."),

  // ——— Impostazioni ———
  t("impostazioni", "cerca", '[aria-label="Cerca nelle impostazioni"]', "Trova un'impostazione", "Scrivi cosa vuoi cambiare, per esempio «testo» o «radio»."),
  t("impostazioni", "versioni", "#dati", "Niente va perso", "Novità: in «Dati e backup» trovi le versioni precedenti dei tuoi dati. Se manca qualcosa, scegli una data e l'hub lo rimette al suo posto.", "2026-12-23"),
  t("impostazioni", "guida", dt("guida"), "La guida", "Da qui rivedi questi fumetti quando vuoi, sezione per sezione."),
];

const seen = (s: HubState) => new Set(s.settings.tourSeen ?? []);
const hiddenNav = (s: HubState) => new Set(s.settings.hiddenNav ?? []);

/** Fumetti di un giro: tutti (a richiesta) o solo quelli non ancora visti. */
export function tipsFor(tour: string, s: HubState, all = false): Tip[] {
  const tr = TOURS.find((x) => x.id === tour);
  if (!tr || (tr.nav && hiddenNav(s).has(tr.nav))) return [];
  const done = seen(s);
  return TIPS.filter((x) => x.tour === tour && (all || !done.has(x.id)));
}

/** Giro da far partire in questa pagina: prima il benvenuto, poi quello della sezione. */
export function tourForPath(path: string, s: HubState): Tour | null {
  if (tipsFor("benvenuto", s).length) return TOURS[0];
  const tr = TOURS.find((x) => x.path === path);
  return tr && tipsFor(tr.id, s).length ? tr : null;
}

/** Ci sono «Novità» (fumetti aggiunti dopo la prima configurazione, non visti) per questa voce del menu? */
export function hasNews(href: string, s: HubState): boolean {
  const since = s.settings.tourSince;
  if (!since) return false;
  const done = seen(s);
  return TIPS.some((x) => x.since > since && !done.has(x.id) && TOURS.find((t) => t.id === x.tour)?.path === href);
}
