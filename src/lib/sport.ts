import type { HubState, SportFixture } from "./types";

/**
 * Catalogo di sport e competizioni. I dati arrivano dall'API pubblica di ESPN (calcio, basket, football americano)
 * e da Jolpica (Formula 1), gratuite e senza chiave.
 * «Dove vederla» in Italia è indicativo (diritti 2026/27) e si può cambiare per ogni competizione.
 */
export interface League {
  slug: string;
  sport: "soccer" | "basketball" | "football";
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

export function tvFor(state: HubState, league: string) {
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
}
export interface StandingTable {
  name: string;
  rows: StandingRow[];
}
export interface MatchEvent {
  minute: string;
  kind: "gol" | "rigore" | "autogol" | "giallo" | "rosso" | "cambio" | "altro";
  text: string;
  side: "home" | "away" | null;
}
export interface MatchDetail extends LiveMatch {
  competition: string;
  venue?: string;
  events: MatchEvent[];
  stats: { label: string; home: string; away: string }[];
  lineups: { side: "home" | "away"; formation?: string; starters: string[]; bench: string[] }[];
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
