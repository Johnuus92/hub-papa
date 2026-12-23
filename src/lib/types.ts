export type ModuleSize = "piccolo" | "grande";

export interface ModuleSlot {
  id: string; // id del modulo nel registro
  visible: boolean;
  size: ModuleSize;
}

export interface QuickLink {
  id: string;
  label: string;
  url: string;
}

export interface Reminder {
  id: string;
  text: string;
  due: string | null; // ISO date-time locale, es. "2026-12-10T09:30"
  done: boolean;
  notified?: boolean;
}

/** Attività (stile lista di cose da fare): sottoattività, priorità, ripetizione, abitudini. */
export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export type TaskStatus = "da-fare" | "in-corso" | "fatta";
export type Priority = 0 | 1 | 2 | 3; // nessuna, bassa, media, alta

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  due: string | null; // YYYY-MM-DD
  time: string; // HH:MM o ""
  repeat: Repeat | "giornaliera";
  habit: boolean; // abitudine: si conta la serie di giorni
  days?: number[]; // abitudine solo in certi giorni della settimana (0 = domenica … 6 = sabato); assente = ogni giorno
  archived?: boolean; // abitudine messa da parte: resta la storia, non compare più fra quelle da fare
  history: string[]; // date (YYYY-MM-DD) in cui un'attività ripetuta è stata fatta
  tags: string[];
  subtasks: Subtask[];
  note: string;
  createdAt: number;
  doneAt: number | null;
  notified?: boolean;
  people?: string[]; // utenti dell'hub taggati (id): la vedono nel loro calendario
  remind?: number | null; // avviso: minuti prima dell'ora (0 = all'ora); null = nessun avviso; assente = il giorno stesso
  location?: string; // indirizzo o luogo
  geo?: { lat: number; lon: number };
  effort?: Effort; // impegno stimato; se manca lo si indovina dal titolo
  focusMin?: number; // minuti di concentrazione (pomodoro) dedicati a questa attività
}

/** Impegno stimato di un'attività. */
export type Effort = "rapida" | "breve" | "concentrata" | "lunga";

/** Sessione di concentrazione completata col pomodoro. */
export interface FocusEntry {
  at: number; // fine della sessione (ms)
  min: number;
  taskId?: string;
}

/** Nota: testo in stile markdown con cartella, etichette e collegamenti. */
export interface NoteDoc {
  id: string;
  title: string;
  icon: string; // emoji
  folder: string; // "" = nessuna cartella
  tags: string[];
  body: string;
  date: string | null; // collegata a un giorno del calendario
  assetId: string | null; // collegata a un titolo del portafoglio
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  /** nota condivisa con altri utenti: id della riga in hub_notes (testo, titolo, icona ed etichette vivono lì) */
  shared?: string | null;
  sharedOwner?: string;
  sharedMembers?: string[];
  /** chi l'ha modificata per ultimo (nome), se non sei tu */
  sharedBy?: string;
}

export interface Workspace {
  tasks: Task[];
  notes: NoteDoc[];
  folders: string[];
  tagColors: Record<string, string>;
  migrated: boolean; // promemoria e appunti vecchi già convertiti
}

export type TxnKind = "entrata" | "spesa" | "risparmio"; // risparmio = soldi messi da parte (investimenti, PAC, fondo pensione…)

export interface BudgetCategory {
  id: string;
  name: string;
  kind: TxnKind;
  monthlyLimit: number | null; // solo per le spese
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  kind: TxnKind;
  categoryId: string;
  amount: number; // sempre positivo
  note: string;
  name?: string; // come si chiama (es. Netflix, Benzina); obbligatorio solo per gli abbonamenti
  remindDays?: number | null; // per movimenti futuri: avviso N giorni prima
}

export interface BudgetData {
  categories: BudgetCategory[];
  transactions: Transaction[];
  catVersion?: number; // categorie nuove già aggiunte (ensureCategories): se poi le togli non tornano
}

export interface NewsSource {
  id: string;
  title: string;
  feedUrl: string;
  siteUrl: string;
  translate: boolean;
  catalog?: string; // feed del catalogo da cui è stata scelta
}

export interface SavedNews {
  id: string;
  title: string;
  link: string;
  source: string;
  date: string | null;
}

export interface NewsData {
  sources: NewsSource[];
  saved: SavedNews[];
  hidden: string[]; // id degli articoli nascosti
}

export interface YtChannel {
  id: string;
  channelId: string;
  title: string;
  thumb: string | null;
  sub?: boolean; // importato dalle iscrizioni YouTube dell'account Google
}

export interface PodcastSub {
  id: string;
  title: string;
  author: string;
  feedUrl: string;
  artwork: string | null;
}

export interface SpotifyItem {
  id: string;
  url: string;
  type: string; // show, episode, playlist, album, track, artist
  spotifyId: string;
  title: string;
  thumb: string | null;
}

/** Audiolibro LibriVox in libreria, con il punto in cui si è arrivati. */
export interface AudiobookSub {
  id: string;
  lvId: string; // id LibriVox
  title: string;
  author: string;
  cover: string | null;
  language: string;
  chapter: number; // indice del capitolo in ascolto
  position: number; // secondi nel capitolo
  chapters: number; // totale capitoli
  updatedAt: number;
}

export interface MediaData {
  channels: YtChannel[];
  podcasts: PodcastSub[];
  audiobooks: AudiobookSub[];
  spotify: SpotifyItem[];
  lastVisit: number; // ultima apertura della pagina Media
  notifiedUntil: number; // ultime notifiche inviate fino a questa data
  ytHidden?: string[]; // canali delle iscrizioni tolti a mano: non vanno reimportati
}

/** Pesi appresi dai clic: fonti e parole. */
export interface Interests {
  sources: Record<string, number>;
  words: Record<string, number>;
}

export interface WatchSymbol {
  id: string;
  symbol: string; // formato TradingView, es. MIL:ENI, NASDAQ:AAPL
  label: string;
}

export interface MarketsData {
  watchlist: WatchSymbol[];
  lastSymbol: string;
  interval: string;
  style: string; // tipo di grafico TradingView
  studies: string[];
}

export type AssetKind = "azione" | "etf" | "obbligazione" | "fondo" | "altro";

export interface BondInfo {
  coupon: number; // cedola annua lorda in % del nominale
  frequency: 1 | 2 | 4; // pagamenti all'anno
  maturity: string; // YYYY-MM-DD
}

export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  symbol: string; // simbolo Yahoo (es. ENI.MI); vuoto = prezzo manuale
  isin: string;
  currency: string; // EUR, USD, GBP…
  manualPrice: number | null; // per obbligazioni: % del nominale
  manualPriceDate: string | null;
  bond: BondInfo | null;
}

export interface Trade {
  id: string;
  portfolioId: string;
  assetId: string;
  date: string;
  side: "acquisto" | "vendita";
  qty: number; // per obbligazioni: valore nominale
  price: number; // per obbligazioni: % del nominale
  fees: number; // in valuta del titolo
}

export interface Portfolio {
  id: string;
  name: string;
}

export interface Scenario {
  label: string;
  rate: number; // rendimento annuo atteso in %
}

export interface PortfoliosData {
  portfolios: Portfolio[];
  assets: Asset[];
  trades: Trade[];
  projection: { monthly: number; years: number; inflation: number; scenarios: Scenario[] };
}

export type Repeat = "no" | "settimanale" | "mensile" | "bimestrale" | "trimestrale" | "quadrimestrale" | "semestrale" | "annuale" | "biennale";

export type DeadlineCategory = "fisco" | "casa" | "bollette" | "auto" | "salute" | "altro";

/** Scadenza o promemoria inserito dall'utente, anche ricorrente. */
export interface Deadline {
  id: string;
  title: string;
  kind: "pagamento" | "incasso" | "promemoria";
  amount: number | null;
  date: string; // prima occorrenza, YYYY-MM-DD
  time: string; // HH:MM, vuoto = tutto il giorno
  repeat: Repeat;
  remindDays: number; // avviso N giorni prima (0 = il giorno stesso)
  note: string;
  done: string[]; // occorrenze segnate come fatte (YYYY-MM-DD)
  category?: DeadlineCategory;
  preset?: string; // id della scadenza generale inserita dall'hub (es. "730")
  opens?: string; // inizio della finestra per la prima occorrenza (es. 730: si può fare da… fino a date)
  people?: string[]; // utenti dell'hub taggati (id): la vedono nel loro calendario
  endDate?: string; // evento su più giorni: ultimo giorno (YYYY-MM-DD)
  endTime?: string; // ora di fine (HH:MM)
  location?: string; // indirizzo o luogo
  geo?: { lat: number; lon: number }; // coordinate del luogo, per la mappa
  skip?: string[]; // occorrenze tolte da un evento che si ripete
  until?: string; // ultimo giorno in cui si ripete (abbonamento disdetto, ultima rata)
  plan?: PaymentPlan; // abbonamento o pagamento fisso, dal calendario del Budget
}

/** Dati di budget di un abbonamento o pagamento fisso. */
export interface PaymentPlan {
  type: "abbonamento" | "pagamento" | "risparmio" | "entrata";
  color: string; // colore del segno nel calendario
  categoryId: string; // categoria del budget in cui registrarlo
  auto: boolean; // addebito automatico: il giorno dopo si registra da solo
  since: string; // l'addebito automatico vale da questo giorno (YYYY-MM-DD), mai per il passato
}

/** Dati di una fornitura luce o gas, per confrontare le offerte del mercato libero. */
export interface BillProfile {
  id: string;
  type: "luce" | "gas";
  supplier: string;
  pricing: "fisso" | "variabile";
  annualUse: number | null; // kWh o Smc all'anno
  unitPrice: number | null; // €/kWh o €/Smc (se variabile: lo spread sull'indice)
  monthlyFee: number | null; // quota fissa di vendita €/mese
}

export interface NotificationsData {
  deadlines: Deadline[];
  notified: string[]; // chiavi già notificate dal browser
  dismissed: string[]; // chiavi nascoste dal centro notifiche
  presetVersion: number; // versione del catalogo di scadenze generali già inserito
  presetsRemoved: string[]; // scadenze generali tolte dall'utente: non vengono reinserite
  bills: BillProfile[];
}

export interface CalendarData {
  token: string; // segreto per l'indirizzo di abbonamento .ics
  feeds: { id: string; name: string; url: string; color: string }[]; // calendari esterni (iCal)
}

export type FontScale = "normale" | "grande" | "molto-grande";
export type Theme = "chiaro" | "scuro";
export type SearchEngine = "google" | "duckduckgo" | "bing";

/** Radio in streaming (Radio Browser, archivio libero e gratuito). */
export interface RadioStation {
  id: string; // stationuuid
  name: string;
  url: string; // flusso audio
  alts?: string[]; // altri flussi della stessa radio, provati se il primo non va
  favicon?: string;
  country?: string;
  tags?: string;
  codec?: string;
  bitrate?: number;
  homepage?: string;
}
export interface RadioData {
  favs: RadioStation[];
  recent: RadioStation[];
}

export interface HubState {
  version: 1;
  sync?: number; // versione del salvataggio (SYNC_VERSION in store.tsx): il database rifiuta le copie più vecchie
  gtasks?: Record<string, string>; // attività dell'hub → id in Google Tasks ("" = cancellata su Google)
  aiUsage?: { day: string; n: number }; // aggiornamenti manuali del riassunto IA nel giorno (max 10)
  usage?: { day: string; s: Record<string, number> }; // sezioni più usate (src/lib/usage.ts)
  layout: ModuleSlot[];
  links: QuickLink[];
  reminders: Reminder[];
  notes: string;
  work: Workspace;
  budget: BudgetData;
  news: NewsData;
  media: MediaData;
  interests: Interests;
  markets: MarketsData;
  portfolios: PortfoliosData;
  notifications: NotificationsData;
  calendar: CalendarData;
  games: GamesData;
  chat: ChatData;
  shared: SharedData;
  shopping: ShoppingData;
  parcels: ParcelsData;
  job: JobData;
  pages: PagesData;
  sport: SportData;
  radio: RadioData;
  focus?: { log: FocusEntry[] }; // sessioni di concentrazione, per «Andamento»
  settings: {
    theme: Theme;
    skin?: string; // tema a colori scelto (src/lib/themes.ts); assente = classico chiaro/scuro
    fontScale: FontScale;
    searchEngine: SearchEngine;
    userName: string;
    weatherCity: { name: string; lat: number; lon: number } | null;
    onboarded: boolean;
    avatar?: string; // foto profilo scelta dall'utente (data URL piccolo, 160px)
    onboardStep?: string; // ultimo passo della configurazione guidata (per riprenderla)
    newsRefreshMin: number; // aggiornamento automatico delle notizie, in minuti
    driveSync?: boolean; // copia automatica di calendario, attività, note e spesa su Google Drive
    hiddenNav?: string[]; // sezioni del menu nascoste (href)
    exportToken?: string; // link segreto per il backup automatico (Comandi Apple)
    holidays?: boolean; // festività italiane nel calendario e negli avvisi (predefinito: sì)
    holidayRemind?: number; // giorni di anticipo dell'avviso (predefinito 1)
    ytImportedAt?: number; // ultima importazione automatica delle iscrizioni YouTube
    tourSince?: string; // giorno della prima configurazione: i fumetti aggiunti dopo sono «Novità»
    tourSeen?: string[]; // fumetti già visti
    tourOff?: boolean; // niente fumetti automatici aprendo le sezioni
    chatSound?: boolean; // false = messaggi in chat senza suono
    alertSound?: boolean; // false = avvisi senza segnale acustico (predefinito: suonano tutti)
    presence?: import("./presence").Manual; // stato scelto in chat (come Teams); assente = automatico
    healthCode?: string; // codice personale per mandare all'hub i dati di Salute (Comando Rapido, app Android)
    healthPrefs?: Record<string, "apple" | "android" | "whoop" | "garmin" | "manuale">; // fonte preferita per misura
  };
  updatedAt: number;
}

/** Giochi del giorno */
export type GameId = "parola" | "sudoku" | "cruciverba" | "dove" | "canzone";
export interface GameResult {
  game: GameId;
  day: string; // YYYY-MM-DD
  points: number; // 0–6
  solved: boolean;
  attempts: number | null;
  seconds: number | null;
  share: string; // testo da condividere (griglia di emoji)
}
export interface GamesData {
  results: Record<string, GameResult>; // chiave `${game}:${day}`
  progress: Record<string, unknown>; // partita in corso, chiave `${game}:${day}`
  shareScores: boolean; // partecipa alle classifiche con gli altri utenti
}

/** Chat: contatti WhatsApp preferiti e ultimo messaggio letto per stanza della chat interna */
export interface WaContact {
  id: string;
  name: string;
  phone: string; // con prefisso internazionale, es. +39 333 1234567
}
export interface ChatData {
  contacts: WaContact[];
  lastRead: Record<string, string>; // stanza → data ISO dell'ultimo messaggio letto
}

/** Evento o attività in cui un altro utente dell'hub ci ha taggato */
export interface SharedItem {
  id: string;
  owner: string; // id utente
  owner_name: string;
  members: string[];
  kind: "evento" | "attivita";
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  repeat: Repeat;
  note: string;
}
export interface SharedData {
  incoming: SharedItem[]; // copia locale di ciò che gli altri hanno condiviso con noi
}

/** Lista della spesa (in locale; con l'accesso attivo vive su Supabase ed è condivisibile) */
export interface ShopList {
  id: string;
  title: string;
  owner: string;
  members: string[];
  created_at: string;
}
export interface ShopItem {
  id: string;
  list_id: string;
  text: string;
  qty: string;
  category: string;
  done: boolean;
  added_by: string; // nome di chi l'ha aggiunto
  created_at: string;
  /** collegamento a Bring: articolo corrispondente e ultimo stato visto là */
  bring_uuid?: string | null;
  bring_state?: "purchase" | "recently" | null;
}
export interface ShoppingData {
  lists: ShopList[];
  items: ShopItem[];
  frequent: Record<string, number>; // articoli comprati più spesso (per i suggerimenti)
  seenAt?: number; // ultima volta che la lista è stata aperta (su qualsiasi dispositivo): spegne il pallino ovunque
}

/** Spedizioni: quelle aggiunte a mano e quelle nascoste (le altre arrivano dalle email) */
export interface ParcelsData {
  manual: { key: string; title: string; carrier: string | null; tracking: string; added: string }[];
  hidden: string[];
  /** Correzioni fatte a mano (anche alle spedizioni trovate nelle email), per chiave. */
  edits?: Record<string, ParcelEdit>;
}
export interface ParcelEdit {
  title?: string;
  merchant?: string;
  carrier?: string | null;
  tracking?: string;
  status?: "ordinato" | "spedito" | "in-consegna" | "ritiro" | "consegnato" | "problema";
  statusAt?: string; // ISO: quando è stato scelto lo stato a mano
}

/** Lavoro: orario settimanale, ferie e permessi. */
export interface WorkSlot {
  start: string; // HH:MM
  end: string;
}
export type LeaveType = "ferie" | "permesso" | "malattia" | "festivo" | "smart" | "trasferta" | "straordinario";
export interface LeaveEntry {
  id: string;
  type: LeaveType;
  date: string; // YYYY-MM-DD
  endDate?: string; // ultimo giorno (per più giorni)
  start?: string; // ore (permesso, straordinario): HH:MM
  end?: string;
  note: string;
}
export interface JobData {
  enabled: boolean;
  name: string; // es. "Lavoro", "Ufficio"
  week: WorkSlot[][]; // indice 0 = domenica … 6 = sabato; [] = giorno libero
  location: string;
  showInCalendar: boolean;
  syncShifts: boolean; // copia anche i turni su Google Calendar / abbonamento (ferie e permessi vanno sempre)
  leaves: boolean; // sezione Ferie e permessi
  entries: LeaveEntry[];
  holidays: boolean; // festività nazionali italiane non lavorative
  patron: string; // santo patrono "MM-DD" ("" = nessuno)
  allowance: { ferieDays: number; permessoHours: number; carryFerie: number; carryPermesso: number; year: number };
}

/** Sport: squadre preferite e prossime partite (dati ESPN e Jolpica, gratuiti). */
export interface SportTeam {
  key: string; // "soccer/ita.1/110"
  sport: "soccer" | "basketball" | "football" | "hockey" | "baseball";
  league: string; // campionato da cui è stata scelta
  id: string;
  name: string;
  logo?: string;
}
export interface SportFav {
  id: string; // con prefisso di fonte (s:… Sofascore, e:… ESPN)
  kind: "team" | "comp" | "match";
  name: string;
  logo?: string;
  sport: string; // chiave dello sport (calcio, basket…)
  date?: string; // per le partite: inizio
}

export interface SportFixture {
  id: string;
  team: string; // key della squadra preferita (o "f1")
  league: string; // slug della competizione
  competition: string; // nome della competizione
  date: string; // ISO UTC
  title: string; // "Inter – Milan" o "GP d'Italia"
  home?: string;
  away?: string;
  venue?: string;
  completed: boolean;
  score?: string; // "2-1"
}
export interface SportData {
  teams: SportTeam[];
  f1: boolean;
  tv: Record<string, string>; // dove vederla, modificabile per competizione
  remind: "giorno" | "prima" | "no"; // avviso: il giorno della partita, anche 30 minuti prima, nessuno
  liveFavs?: boolean; // avvisi in diretta (inizio, gol, risultato) per le squadre preferite; predefinito sì
  inCalendar: boolean;
  follow?: string[]; // competizioni seguite in «Risultati» e «Classifiche»
  sofa?: boolean; // dati avanzati da Sofascore (fonte non ufficiale): attivi se non è false
  favs?: SportFav[]; // squadre e competizioni preferite (stella)
  bells?: SportFav[]; // notifiche attive (campanella): partite, squadre, competizioni
  lastSport?: string; // ultimo sport aperto
  fixtures: SportFixture[];
  fetchedAt: number;
}

/** Pagine personali (stile Notion): blocchi di testo, liste e tabelle. */
export type ColumnType = "testo" | "numero" | "data" | "si-no" | "scelta" | "euro";
export interface PageColumn {
  id: string;
  name: string;
  type: ColumnType;
  options?: string[]; // per "scelta"
}
export type PageBlock =
  | { id: string; kind: "titolo"; text: string }
  | { id: string; kind: "testo"; text: string }
  | { id: string; kind: "lista"; items: { id: string; text: string; done: boolean }[] }
  | { id: string; kind: "tabella"; columns: PageColumn[]; rows: { id: string; cells: Record<string, string | number | boolean | null> }[] }
  | { id: string; kind: "link"; url: string; label: string };
export interface CustomPage {
  id: string;
  title: string;
  icon: string;
  blocks: PageBlock[];
  inMenu: boolean;
  createdAt: number;
  updatedAt: number;
}
export interface PagesData {
  list: CustomPage[];
}
