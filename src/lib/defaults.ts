import type { BudgetCategory, HubState, QuickLink } from "./types";

/** Siti suggeriti: si aggiungono con un clic, nessuno è preimpostato. */
export const SUGGESTED_LINKS: QuickLink[] = [
  { id: "fineco", label: "Fineco", url: "https://www.finecobank.com/it/online/" },
  { id: "investing", label: "Investing", url: "https://it.investing.com/" },
  { id: "borsaitaliana", label: "Borsa Italiana", url: "https://www.borsaitaliana.it/" },
  { id: "yahoo", label: "Yahoo Finance", url: "https://finance.yahoo.com/" },
  { id: "bloomberg", label: "Bloomberg", url: "https://www.bloomberg.com/" },
  { id: "reuters", label: "Reuters", url: "https://www.reuters.com/markets/" },
  { id: "cnbc", label: "CNBC", url: "https://www.cnbc.com/" },
  { id: "sole24ore", label: "Il Sole 24 Ore", url: "https://www.ilsole24ore.com/" },
  { id: "youtube", label: "YouTube", url: "https://www.youtube.com/" },
  { id: "spotify", label: "Spotify", url: "https://open.spotify.com/" },
  { id: "corriere", label: "Corriere della Sera", url: "https://www.corriere.it/" },
  { id: "repubblica", label: "la Repubblica", url: "https://www.repubblica.it/" },
  { id: "ansa", label: "ANSA", url: "https://www.ansa.it/" },
  { id: "milanofinanza", label: "Milano Finanza", url: "https://www.milanofinanza.it/" },
  { id: "marketwatch", label: "MarketWatch", url: "https://www.marketwatch.com/" },
  { id: "wsj", label: "Wall Street Journal", url: "https://www.wsj.com/" },
  { id: "ft", label: "Financial Times", url: "https://www.ft.com/" },
  { id: "ispi", label: "ISPI", url: "https://www.ispionline.it/" },
  { id: "limes", label: "Limes", url: "https://www.limesonline.com/" },
  { id: "gazzetta", label: "La Gazzetta dello Sport", url: "https://www.gazzetta.it/" },
  { id: "meteoit", label: "3B Meteo", url: "https://www.3bmeteo.com/" },
  { id: "amazon", label: "Amazon", url: "https://www.amazon.it/" },
  { id: "inps", label: "INPS", url: "https://www.inps.it/" },
  { id: "agenzia", label: "Agenzia delle Entrate", url: "https://www.agenziaentrate.gov.it/" },
];
export const DEFAULT_LINKS = SUGGESTED_LINKS.slice(0, 10); // i vecchi preimpostati (per riconoscerli e toglierli)

const cat = (id: string, name: string, kind: BudgetCategory["kind"]): BudgetCategory => ({
  id,
  name,
  kind,
  monthlyLimit: null,
});

/** Dove si mettono i soldi da parte. */
export const SAVING_CATEGORIES: BudgetCategory[] = [
  cat("investimenti", "Investimenti", "risparmio"),
  cat("pac", "PAC", "risparmio"),
  cat("fondo-pensione", "Fondo pensione", "risparmio"),
  cat("conto-deposito", "Conto deposito", "risparmio"),
  cat("polizze-vita", "Polizze vita", "risparmio"),
  cat("altri-risparmi", "Altri risparmi", "risparmio"),
];

export const DEFAULT_CATEGORIES: BudgetCategory[] = [
  cat("pensione", "Stipendio o pensione", "entrata"),
  cat("cedole", "Cedole e dividendi", "entrata"),
  cat("affitti", "Affitti", "entrata"),
  cat("altre-entrate", "Altre entrate", "entrata"),
  cat("casa", "Casa e mutuo", "spesa"),
  cat("bollette", "Bollette", "spesa"),
  cat("abbonamenti", "Abbonamenti", "spesa"),
  cat("alimentari", "Spesa alimentare", "spesa"),
  cat("trasporti", "Auto e trasporti", "spesa"),
  cat("salute", "Salute", "spesa"),
  cat("assicurazioni", "Assicurazioni", "spesa"),
  cat("tasse", "Tasse e imposte", "spesa"),
  cat("svago", "Tempo libero e viaggi", "spesa"),
  cat("abbigliamento", "Abbigliamento", "spesa"),
  cat("regali", "Regali", "spesa"),
  cat("altre-spese", "Altre spese", "spesa"),
  ...SAVING_CATEGORIES,
];

export const DEFAULT_STATE: HubState = {
  version: 1,
  layout: [
    { id: "meteo", visible: true, size: "grande" },
    { id: "mercati", visible: true, size: "grande" },
    { id: "squadre", visible: true, size: "grande" },
    { id: "link", visible: true, size: "grande" },
    { id: "notizie", visible: true, size: "grande" },
    { id: "novita", visible: true, size: "grande" },
    { id: "scadenze", visible: true, size: "piccolo" },
    { id: "posta", visible: true, size: "piccolo" },
    { id: "promemoria", visible: false, size: "piccolo" },
    { id: "portafogli", visible: true, size: "piccolo" },
    { id: "budget", visible: true, size: "piccolo" },
    { id: "note", visible: true, size: "piccolo" },
  ],
  links: [],
  reminders: [],
  notes: "",
  shared: { incoming: [] },
  parcels: { manual: [], hidden: [] },
  job: {
    enabled: false,
    name: "Lavoro",
    week: [[], [{ start: "09:00", end: "13:00" }, { start: "14:00", end: "18:00" }], [{ start: "09:00", end: "13:00" }, { start: "14:00", end: "18:00" }], [{ start: "09:00", end: "13:00" }, { start: "14:00", end: "18:00" }], [{ start: "09:00", end: "13:00" }, { start: "14:00", end: "18:00" }], [{ start: "09:00", end: "13:00" }, { start: "14:00", end: "18:00" }], []],
    location: "",
    showInCalendar: true,
    syncShifts: false,
    leaves: true,
    entries: [],
    holidays: true,
    patron: "",
    allowance: { ferieDays: 26, permessoHours: 72, carryFerie: 0, carryPermesso: 0, year: 2026 },
  },
  pages: { list: [] },
  radio: { favs: [], recent: [] },
  sport: { teams: [], f1: false, tv: {}, remind: "prima", inCalendar: true, follow: ["ita.1", "uefa.champions"], fixtures: [], fetchedAt: 0 },
  shopping: { lists: [], items: [], frequent: {} },
  chat: { contacts: [], lastRead: {} },
  games: { results: {}, progress: {}, shareScores: true },
  work: { tasks: [], notes: [], folders: ["Casa", "Finanza", "Personale"], tagColors: {}, migrated: false },
  budget: { categories: DEFAULT_CATEGORIES, transactions: [] },
  news: { sources: [], saved: [], hidden: [] },
  media: { channels: [], podcasts: [], audiobooks: [], spotify: [], lastVisit: 0, notifiedUntil: 0 },
  interests: { sources: {}, words: {} },
  notifications: { deadlines: [], notified: [], dismissed: [], presetVersion: 0, presetsRemoved: [], bills: [] },
  calendar: { token: "", feeds: [] },
  portfolios: {
    portfolios: [],
    assets: [],
    trades: [],
    projection: {
      monthly: 0,
      years: 10,
      inflation: 2,
      scenarios: [
        { label: "Prudente", rate: 2 },
        { label: "Medio", rate: 4.5 },
        { label: "Ottimista", rate: 7 },
      ],
    },
  },
  markets: { watchlist: [], lastSymbol: "INDEX:FTSEMIB", interval: "D", style: "1", studies: [] },
  settings: {
    theme: "chiaro",
    fontScale: "grande",
    searchEngine: "google",
    userName: "",
    weatherCity: null,
    onboarded: false,
    newsRefreshMin: 5,
  },
  updatedAt: 0,
};

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
