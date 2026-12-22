"use client";

import { LEAGUES, leagueOf, type LiveMatch, type StandingTable } from "@/lib/sport";
import type { SportFixture } from "@/lib/types";
import { sportOf, type Comp, type CompPage, type Ev, type PlayerPage, type TeamPage } from "./model";
import { sofaComp, sofaDay, sofaPlayer, sofaTeam } from "./sofa";

/**
 * Punto unico per i dati sportivi: prima Sofascore, se non risponde ESPN (dove esiste).
 * Ogni risultato dice da quale fonte arriva.
 */

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const d = await r.json();
  if (!r.ok) throw new Error((d as { error?: string }).error ?? "Dati non disponibili");
  return d as T;
}

/** Loghi delle leghe ESPN già visti (dal tabellone), per mostrarli anche nella pagina partita. */
const LEAGUE_LOGOS = new Map<string, string>();
export const espnLeagueLogo = (league: string) => LEAGUE_LOGOS.get(league);
export const espnComp = (league: string, sport: string, logo?: string): Comp => ({ id: `e:${league}`, name: leagueOf(league)?.name ?? league, sport, priority: 100 - LEAGUES.findIndex((l) => l.slug === league), ...(logo ? { logo } : {}) });
export const espnEv = (m: LiveMatch, sport: string): Ev => {
  if (m.leagueLogo) LEAGUE_LOGOS.set(m.league, m.leagueLogo);
  return espnEvOf(m, sport);
};
const espnEvOf = (m: LiveMatch, sport: string): Ev => ({
  id: `e:${m.league}:${m.id}`,
  sport,
  comp: espnComp(m.league, sport, m.leagueLogo),
  date: m.date,
  state: m.state,
  status: m.status,
  home: { ...m.home, id: `e:${m.league}:${m.home.id}` },
  away: { ...m.away, id: `e:${m.league}:${m.away.id}` },
});

function espnLeagues(sportKey: string): string[] {
  const s = sportOf(sportKey);
  if (!s.espn) return [];
  return s.espn.leagues.length ? s.espn.leagues : LEAGUES.filter((l) => l.sport === s.espn!.sport).map((l) => l.slug);
}

export interface DayResult {
  events: Ev[];
  src: "s" | "e" | null;
  note?: string;
}

export async function dayEvents(sportKey: string, date: string): Promise<DayResult> {
  const sport = sportOf(sportKey);
  let note = "";
  try {
    return { events: await sofaDay(sport.sofa, date), src: "s" };
  } catch (e) {
    note = (e as Error).message;
  }
  const leagues = espnLeagues(sportKey);
  if (!leagues.length) return { events: [], src: null, note: `${note}. Per ${sport.name.toLowerCase()} non c'è una fonte di riserva.` };
  const parts = await Promise.all(leagues.map((l) => json<LiveMatch[]>(`/api/sport?op=scoreboard&league=${l}&date=${date.replaceAll("-", "")}`).catch(() => [] as LiveMatch[])));
  return { events: parts.flat().map((m) => espnEv(m, sportKey)), src: "e", note };
}

/** Stato aggiornato (punteggio, in corso, finita) di una partita ESPN dal tabellone del suo giorno. */
export async function espnFresh(e: Ev): Promise<Ev> {
  const [, league, id] = e.id.split(":");
  if (!e.id.startsWith("e:") || !id) return e;
  // il tabellone dell'hub è diviso per giorno italiano (anche le partite della notte americana)
  const day = new Date(e.date).toLocaleDateString("en-CA", { timeZone: "Europe/Rome" }).replaceAll("-", "");
  const list = await json<LiveMatch[]>(`/api/sport?op=scoreboard&league=${league}&date=${day}`).catch(() => [] as LiveMatch[]);
  const m = list.find((x) => x.id === id);
  return m ? espnEv(m, e.sport) : e;
}

export const espnSportKey = (league: string) => {
  const s = leagueOf(league)?.sport;
  return s === "basketball" ? "basket" : s === "football" ? "football-americano" : s === "hockey" ? "hockey" : s === "baseball" ? "baseball" : "calcio";
};

export async function teamPage(id: string): Promise<TeamPage> {
  if (id.startsWith("s:")) return sofaTeam(id);
  const [, league, team] = id.split(":");
  const l = leagueOf(league);
  if (!l) throw new Error("Squadra non valida");
  const sport = espnSportKey(league);
  const [info, fx] = await Promise.all([
    json<{ name?: string; logo?: string; venue?: string; manager?: string; players: { id: string; name: string; number?: string; pos?: string; age?: number; country?: string; photo?: string }[] }>(`/api/sport?op=roster&league=${league}&team=${team}`),
    json<SportFixture[]>(`/api/sport?op=schedule&sport=${l.sport}&league=${league}&team=${team}`).catch(() => [] as SportFixture[]),
  ]);
  const toEv = (f: SportFixture): Ev => ({
    id: `e:${f.league}:${f.id.split(":").pop()}`,
    sport,
    comp: espnComp(f.league, sport),
    date: f.date,
    state: f.completed ? "post" : "pre",
    status: f.completed ? "Finale" : new Date(f.date).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }),
    home: { id: "", name: f.home ?? "", ...(f.score ? { score: f.score.split("-")[0] } : {}) },
    away: { id: "", name: f.away ?? "", ...(f.score ? { score: f.score.split("-")[1] } : {}) },
  });
  return {
    team: { id, name: info.name ?? "Squadra", logo: info.logo, venue: info.venue, manager: info.manager, sport },
    next: fx.filter((f) => !f.completed).map(toEv).slice(0, 10),
    last: fx.filter((f) => f.completed).map(toEv).reverse().slice(0, 10),
    comps: [...new Set(fx.map((f) => f.league))].map((x) => espnComp(x, sport)),
    players: info.players.map((p) => ({ ...p, id: "" })),
    src: "e",
  };
}

export async function compPage(id: string, season?: string): Promise<CompPage> {
  if (id.startsWith("s:")) return sofaComp(id, season);
  const league = id.slice(2);
  const sport = espnSportKey(league);
  const now = new Date();
  const y = now.getFullYear();
  const years = now.getMonth() >= 6 ? [y, y + 1] : [y - 1, y]; // la stagione va da agosto a maggio
  const [tables, ...seasons] = await Promise.all([
    json<StandingTable[]>(`/api/sport?op=standings&league=${league}`).catch(() => [] as StandingTable[]),
    ...years.map((yy) => json<LiveMatch[]>(`/api/sport?op=scoreboard&league=${league}&date=${yy}`).catch(() => [] as LiveMatch[])),
  ]);
  const all = [...new Map(seasons.flat().map((m) => [m.id, m])).values()].sort((a, b) => a.date.localeCompare(b.date));
  const past = all.filter((m) => m.state !== "pre");
  const future = all.filter((m) => m.state === "pre");
  return {
    comp: espnComp(league, sport, all.find((m) => m.leagueLogo)?.leagueLogo),
    seasons: [],
    tables: tables.map((t) => ({ name: t.name, kind: t.kind, rows: t.rows.map((r) => ({ ...r, team: { ...r.team, id: `e:${league}:${r.team.id}` } })) })),
    last: past.slice(-20).reverse().map((m) => espnEv(m, sport)),
    next: future.slice(0, 20).map((m) => espnEv(m, sport)),
    top: [],
    src: "e",
  };
}

export async function playerPage(id: string, pick?: { comp: string; season: string }): Promise<PlayerPage> {
  if (!id.startsWith("s:")) throw new Error("La scheda del giocatore arriva solo da Sofascore");
  return sofaPlayer(id, pick);
}
