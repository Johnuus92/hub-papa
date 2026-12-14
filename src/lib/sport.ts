import type { HubState, SportFixture } from "./types";

/**
 * Catalogo di sport e competizioni. I dati arrivano dall'API pubblica di ESPN (calcio, basket, football americano)
 * e da Jolpica (Formula 1), gratuite e senza chiave.
 * «Dove vederla» in Italia è indicativo (diritti 2026/27) e si può cambiare per ogni competizione.
 */
export interface League {
  slug: string;
  sport: "soccer" | "basketball" | "football" | "hockey" | "baseball";
  name: string;
  tv: string;
  pick?: boolean; // si può scegliere una squadra da qui
}

export const LEAGUES: League[] = [
  { slug: "ita.1", sport: "soccer", name: "Serie A", tv: "DAZN (alcune anche su Sky Sport e NOW)", pick: true },
  { slug: "ita.2", sport: "soccer", name: "Serie B", tv: "DAZN e Prime Video (LaB Channel)", pick: true },
  { slug: "eng.1", sport: "soccer", name: "Premier League", tv: "Sky Sport e NOW", pick: true },
  { slug: "esp.1", sport: "soccer", name: "LaLiga", tv: "DAZN", pick: true },
  { slug: "ger.1", sport: "soccer", name: "Bundesliga", tv: "Sky Sport e NOW", pick: true },
  { slug: "fra.1", sport: "soccer", name: "Ligue 1", tv: "Ligue 1+ (una partita per giornata su Sky)", pick: true },
  { slug: "uefa.nations", sport: "soccer", name: "Nazionali (Nations League)", tv: "Rai (in chiaro)", pick: true },
  { slug: "ita.coppa_italia", sport: "soccer", name: "Coppa Italia", tv: "Mediaset (Canale 5 / Italia 1)" },
  { slug: "ita.super_cup", sport: "soccer", name: "Supercoppa italiana", tv: "Mediaset" },
  { slug: "uefa.champions", sport: "soccer", name: "Champions League", tv: "Sky Sport e NOW (una partita del mercoledì su Prime Video)" },
  { slug: "uefa.europa", sport: "soccer", name: "Europa League", tv: "Sky Sport e NOW" },
  { slug: "uefa.europa.conf", sport: "soccer", name: "Conference League", tv: "Sky Sport e NOW" },
  { slug: "fifa.worldq.uefa", sport: "soccer", name: "Qualificazioni Mondiali", tv: "Rai (in chiaro)" },
  { slug: "uefa.euro", sport: "soccer", name: "Europei", tv: "Rai (in chiaro) e Sky" },
  { slug: "fifa.world", sport: "soccer", name: "Mondiali", tv: "Rai (in chiaro) e DAZN" },
  { slug: "fifa.friendly", sport: "soccer", name: "Amichevoli", tv: "Rai (in chiaro)" },
  { slug: "nba", sport: "basketball", name: "NBA", tv: "Sky Sport e NBA League Pass", pick: true },
  { slug: "nfl", sport: "football", name: "NFL (football americano)", tv: "DAZN e NFL Game Pass", pick: true },
  { slug: "wnba", sport: "basketball", name: "WNBA", tv: "NBA League Pass" },
  { slug: "mens-college-basketball", sport: "basketball", name: "NCAA basket", tv: "ESPN Player / streaming USA" },
  { slug: "college-football", sport: "football", name: "NCAA football", tv: "ESPN Player / streaming USA" },
  { slug: "nhl", sport: "hockey", name: "NHL", tv: "NHL.tv / Sky Sport (alcune partite)", pick: true },
  { slug: "mlb", sport: "baseball", name: "MLB", tv: "MLB.tv / Sky Sport (alcune partite)", pick: true },
];
export const F1_TV = "Sky Sport F1 e NOW (alcuni GP in chiaro su TV8)";
export const leagueOf = (slug: string) => LEAGUES.find((l) => l.slug === slug);

/** Competizioni da controllare per una squadra scelta da un campionato. */
export function competitionsFor(sport: string, league: string): string[] {
  if (sport !== "soccer") return [league];
  if (league === "uefa.nations") return ["uefa.nations", "fifa.worldq.uefa", "uefa.euro", "fifa.world", "fifa.friendly"];
  const cups = league.startsWith("ita.") ? ["ita.coppa_italia", "ita.super_cup"] : [];
  return [league, ...cups, "uefa.champions", "uefa.europa", "uefa.europa.conf"];
}

/** Competizioni Sofascore → campionato ESPN corrispondente (per canali TV e riserva dati). */
export const SOFA_ESPN: Record<string, string> = {
  "s:23": "ita.1", "s:53": "ita.2", "s:17": "eng.1", "s:8": "esp.1", "s:35": "ger.1", "s:34": "fra.1", "s:10783": "uefa.nations",
  "s:328": "ita.coppa_italia", "s:341": "ita.super_cup", "s:7": "uefa.champions", "s:679": "uefa.europa", "s:17015": "uefa.europa.conf",
  "s:11": "fifa.worldq.uefa", "s:1": "uefa.euro", "s:16": "fifa.world", "s:851": "fifa.friendly", "s:132": "nba", "s:9464": "nfl",
};
export function tvFor(state: HubState, league: string) {
  league = SOFA_ESPN[league] ?? league;
  return state.sport.tv[league] ?? (league === "f1" ? F1_TV : leagueOf(league)?.tv ?? "");
}

/** Prossime partite (non giocate) delle squadre preferite, in ordine di data. */
export function upcoming(state: HubState, now: number) {
  return state.sport.fixtures.filter((f) => !f.completed && new Date(f.date).getTime() > now - 3 * 3600 * 1000).sort((a, b) => a.date.localeCompare(b.date));
}

/** Data e ora locali (YYYY-MM-DD, HH:MM) di una partita. */
export function localWhen(f: SportFixture) {
  // sempre ora italiana, anche quando il calcolo avviene sul server
  const s = new Date(f.date).toLocaleString("sv-SE", { timeZone: "Europe/Rome", hour12: false });
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

/* ---------- Risultati, classifiche e dettaglio partita (forme già tradotte dal server) ---------- */

export interface LiveMatch {
  id: string;
  league: string;
  date: string;
  state: "pre" | "in" | "post";
  status: string; // "20:45", "67'", "Intervallo", "Finale", "Rinviata"
  home: { id: string; name: string; logo?: string; score?: string; winner?: boolean };
  away: { id: string; name: string; logo?: string; score?: string; winner?: boolean };
  leagueLogo?: string; // logo ufficiale della lega (dal tabellone ESPN)
}
export interface StandingRow {
  rank: number;
  team: { id: string; name: string; logo?: string };
  played: number;
  win: number;
  draw: number;
  loss: number;
  gf: number;
  ga: number;
  diff: number;
  points: number;
  pct?: string; // basket/NFL: percentuale vittorie
  zone?: { color: string; label: string };
  seed?: number; // testa di serie per i playoff (NFL, NBA…)
  clinch?: string; // x, y, z, e… come su ESPN
  extra?: { key: string; label: string; title: string; value: string }[]; // colonne in più da ESPN
}
export interface StandingTable {
  name: string;
  rows: StandingRow[];
  kind?: "conference" | "division"; // NFL e NBA: classifica playoff per conference o per division
}
export interface MatchEvent {
  minute: string;
  player?: string;
  kind: "gol" | "rigore" | "autogol" | "giallo" | "rosso" | "cambio" | "altro";
  text: string;
  side: "home" | "away" | null;
}
export interface MatchPlayer {
  id: string;
  name: string;
  short: string; // cognome, per il campo
  jersey?: string;
  pos?: string; // sigla ESPN (G, CD-L, AM-R, CF…)
  place?: number; // posto nello schieramento (1 = portiere)
  photo?: string;
  starter: boolean;
  subIn?: string; // minuto di entrata
  subOut?: string; // minuto di uscita
  goals: number;
  assists: number;
  yellow: boolean;
  red: boolean;
  stats: { label: string; value: string }[];
  rating?: number; // stima dell'hub o voto Sofascore
  lat?: number; // ordine da sinistra a destra nella linea, se la fonte lo dà già (Sofascore)
}
export interface MatchLineup {
  side: "home" | "away";
  formation?: string;
  starters: MatchPlayer[];
  bench: MatchPlayer[];
  coach?: string;
}
export interface MatchShot {
  minute: number;
  side: "home" | "away";
  kind: "gol" | "porta" | "fuori" | "murato";
  player?: string;
  x?: number; // 0-1 verso la porta avversaria (solo se la fonte dà la posizione)
  y?: number;
  xg?: number; // gol attesi (solo Sofascore)
}
export interface PastGame {
  date: string;
  home: string;
  away: string;
  score: string;
  competition?: string;
  result?: "V" | "N" | "P"; // dal punto di vista della squadra
}
export interface MatchDetail extends LiveMatch {
  competition: string;
  venue?: string;
  referee?: string;
  attendance?: number;
  events: MatchEvent[];
  stats: { group: string; label: string; home: string; away: string; hv: number; av: number }[];
  lineups: MatchLineup[];
  momentum: number[]; // per minuto: > 0 spinge la squadra di casa, < 0 quella ospite
  shots: MatchShot[];
  h2h: PastGame[];
  form: { side: "home" | "away"; games: PastGame[] }[];
  source?: "sofascore"; // voti, momentum, tiri e statistiche arrivano da Sofascore
  sport?: string; // chiave SPORTS (calcio, basket…)
  compId?: string; // competizione, con prefisso di fonte
  round?: string;
  duel?: { home: number; away: number; draws: number }; // bilancio degli scontri diretti
  highlights?: import("./sportdata/model").Highlight[];
  sofaId?: number; // id della partita su Sofascore (posizioni medie, heatmap)
  theme?: { primary: string; secondary: string }; // colori della competizione
  colors?: { home: string; away: string }; // colori delle squadre
  us?: UsDetail; // basket, football americano e altri sport a punti: tabellino, parziali, azioni
  venueInfo?: VenueRef; // stadio o palazzetto, per la sua pagina
  missing?: MissingPlayer[]; // infortunati, squalificati, in dubbio
}
export interface MissingPlayer {
  side: "home" | "away";
  id?: string;
  name: string;
  photo?: string;
  pos?: string;
  doubt: boolean;
  kind: "infortunio" | "squalifica" | "altro";
  reason: string;
  until?: number; // fine prevista (secondi)
}

/* ---------- sport a punti (basket, football americano, hockey…) ---------- */

export interface VenueRef {
  name: string;
  city?: string;
  capacity?: number;
  photo?: string;
  indoor?: boolean;
  grass?: boolean;
}
export interface BoxRow {
  id: string;
  name: string;
  short: string;
  jersey?: string;
  pos?: string;
  photo?: string;
  starter?: boolean;
  dnp?: string; // motivo se non ha giocato
  stats: string[];
}
export interface BoxGroup {
  key: string;
  title: string;
  labels: string[];
  descriptions?: string[];
  rows: BoxRow[];
  totals?: string[];
}
export interface UsPlay {
  period: number;
  clock: string;
  text: string;
  side: "home" | "away" | null;
  home: number;
  away: number;
  scoring: boolean;
  points?: number;
  kind?: string;
}
export interface UsDrive {
  side: "home" | "away" | null;
  period: number;
  start: string; // es. «Proprie 25»
  startYard?: number; // 0-100 dalla propria end zone
  endYard?: number;
  result: string;
  yards: number;
  plays: number;
  time: string;
  score: boolean;
  desc: string;
}
export interface UsShot {
  x: number; // 0-50 in larghezza (piedi)
  y: number; // 0-47 dalla linea di fondo (piedi), metà campo attaccata
  made: boolean;
  side: "home" | "away";
  three: boolean;
  player?: string;
  text: string;
  period: number;
}
export interface UsDetail {
  periods: { labels: string[]; home: string[]; away: string[] };
  box: { side: "home" | "away"; groups: BoxGroup[] }[];
  leaders: { side: "home" | "away"; items: { label: string; value: string; name: string; id?: string; photo?: string }[] }[];
  winProb: { p: number; period: number }[]; // probabilità di vittoria della squadra di casa (0-1) azione per azione
  plays: UsPlay[];
  drives?: UsDrive[];
  shots?: UsShot[];
  injuries?: { side: "home" | "away"; name: string; status: string; detail?: string }[];
  odds?: string;
  series?: string;
  periodName: string; // «Quarto», «Tempo», «Periodo», «Inning»
}
export interface F1Standings {
  drivers: { pos: number; name: string; team: string; points: number; wins: number }[];
  teams: { pos: number; name: string; points: number; wins: number }[];
}

/** Competizioni seguite nei risultati: quelle scelte, più quelle delle squadre preferite. */
export function followedLeagues(state: HubState): string[] {
  const s = new Set(state.sport.follow ?? []);
  for (const t of state.sport.teams) s.add(t.league);
  return [...s].filter((l) => leagueOf(l));
}

/* ---------- schieramento sul campo ---------- */

const posCore = (pos = "") => pos.toUpperCase().replace(/-[LRC]$/, "");
/** Quanto è avanzato un ruolo: 0 portiere … 5 punta. */
export function depthOf(p: MatchPlayer): number {
  const c = posCore(p.pos);
  if (p.place === 1 || c === "G" || c === "GK") return 0;
  if (/^(L|R)?WB$/.test(c)) return 1.6;
  if (/^(CD|CB|D|LB|RB|SW|LCB|RCB)$/.test(c)) return 1;
  if (/^(DM|CDM|LDM|RDM)$/.test(c)) return 2;
  if (/^(AM|CAM|LAM|RAM)$/.test(c)) return 4;
  if (/^(LW|RW|W|LM-F|RM-F)$/.test(c)) return 4.5;
  if (/^(F|CF|ST|LF|RF|SS|FW)$/.test(c)) return 5;
  if (/^(M|CM|LM|RM|LCM|RCM)$/.test(c)) return 3;
  return 3;
}
/** Lato del campo dal punto di vista del giocatore: 0 fascia sinistra … 1 centro … 2 fascia destra. */
export function sideOfRole(p: MatchPlayer): number {
  const s = (p.pos ?? "").toUpperCase();
  // le fasce (LM, RB, LW…) stanno più in fuori dei centrali spostati (CM-L, CD-R…)
  if (/^L/.test(s)) return 0;
  if (/-L$/.test(s)) return 0.5;
  if (/^R/.test(s)) return 2;
  if (/-R$/.test(s)) return 1.5;
  return 1;
}
export function roleIt(p: MatchPlayer): string {
  const d = depthOf(p);
  return d === 0 ? "Portiere" : d < 2 ? "Difensore" : d < 4.5 ? "Centrocampista" : "Attaccante";
}
/** Righe dello schieramento (dal portiere alle punte), ciascuna ordinata da sinistra a destra. */
export function pitchRows(l: MatchLineup): MatchPlayer[][] {
  const gk = l.starters.filter((p) => depthOf(p) === 0).slice(0, 1);
  const rest = l.starters.filter((p) => !gk.includes(p)).sort((a, b) => depthOf(a) - depthOf(b) || (a.place ?? 99) - (b.place ?? 99));
  const counts = (l.formation ?? "").split("-").map(Number).filter((x) => x > 0);
  let rows: MatchPlayer[][] = [];
  if (counts.length && counts.reduce((a, b) => a + b, 0) === rest.length) {
    let i = 0;
    rows = counts.map((c) => rest.slice(i, (i += c)));
  } else {
    const by = new Map<number, MatchPlayer[]>();
    for (const p of rest) by.set(Math.round(depthOf(p)), [...(by.get(Math.round(depthOf(p))) ?? []), p]);
    rows = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  }
  return [gk, ...rows].filter((r) => r.length).map((r) => [...r].sort((a, b) => (a.lat ?? sideOfRole(a)) - (b.lat ?? sideOfRole(b)) || (a.place ?? 0) - (b.place ?? 0)));
}
