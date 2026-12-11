import { SOFA_ESPN } from "./sport";
import type { MatchDetail, MatchEvent, MatchLineup, MatchPlayer, MatchShot, PastGame } from "./sport";

/**
 * Dati avanzati da Sofascore (fonte NON ufficiale, senza API pubblica), chiesti solo dal browser: voti, momentum, tiri con xG,
 * statistiche dettagliate e foto. Le richieste partono solo dal browser; se Sofascore
 * rifiuta si resta sui dati ESPN. Richieste normali, nessun tentativo di aggirare blocchi.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON esterno non documentato */

import { sofaGet, compOf, playerPhoto, sofaHighlights, teamLogo } from "./sportdata/sofa";
import { STATUS_IT, liveMinute, sportBySofa } from "./sportdata/model";

export const sofaPhoto = playerPhoto;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(fc|ac|as|ss|ssc|us|cf|afc|sc|calcio|club|de|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
function sameTeam(a: string, b: string) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const tx = x.split(" ").filter((t) => t.length > 3);
  return tx.some((t) => y.split(" ").includes(t));
}

const memo = new Map<string, number | null>();
const ESPN_SOFA = Object.fromEntries(Object.entries(SOFA_ESPN).map(([s, e]) => [e, s.slice(2)]));

/**
 * Trova la partita su Sofascore per data e squadre. L'elenco del giorno di Sofascore
 * (scheduled-events) può rispondere 404: si cercano prima le partite della competizione
 * (ultime e prossime della stagione in corso), poi il giorno.
 */
export async function findSofaEvent(m: Pick<MatchDetail, "id" | "date" | "home" | "away" | "league">): Promise<number | null> {
  if (memo.has(m.id)) return memo.get(m.id)!;
  const t = new Date(m.date).getTime();
  const match = (list: any[]) =>
    list.find((e: any) => Math.abs(e.startTimestamp * 1000 - t) < 3 * 3600 * 1000 && sameTeam(e.homeTeam?.name ?? "", m.home.name) && sameTeam(e.awayTeam?.name ?? "", m.away.name));
  const tid = ESPN_SOFA[m.league] ?? (m.league.startsWith("s:") ? m.league.slice(2) : undefined);
  const tries: string[] = [];
  if (tid) {
    try {
      const sid = (await sofaGet(`unique-tournament/${tid}/seasons`))?.seasons?.[0]?.id;
      if (sid) tries.push(`unique-tournament/${tid}/season/${sid}/events/next/0`, `unique-tournament/${tid}/season/${sid}/events/last/0`, `unique-tournament/${tid}/season/${sid}/events/last/1`);
    } catch {
      /* competizione non trovata: si prova col giorno */
    }
  }
  for (const d of new Set([new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }), new Date(t).toISOString().slice(0, 10)])) tries.push(`sport/football/scheduled-events/${d}`);
  for (const path of tries) {
    try {
      const ev = match((await sofaGet(path))?.events ?? []);
      if (ev) {
        memo.set(m.id, ev.id);
        return ev.id;
      }
    } catch {
      /* si passa al tentativo successivo */
    }
  }
  memo.set(m.id, null);
  return null;
}

const STAT_IT: Record<string, string> = {
  "Ball possession": "Possesso palla",
  "Expected goals": "Gol attesi (xG)",
  "Big chances": "Grandi occasioni",
  "Big chances scored": "Grandi occasioni segnate",
  "Big chances missed": "Grandi occasioni sprecate",
  "Total shots": "Tiri totali",
  "Shots on target": "Tiri in porta",
  "Shots off target": "Tiri fuori",
  "Blocked shots": "Tiri respinti",
  "Shots inside box": "Tiri in area",
  "Shots outside box": "Tiri da fuori area",
  "Hit woodwork": "Legni",
  "Corner kicks": "Calci d'angolo",
  Offsides: "Fuorigioco",
  Fouls: "Falli",
  "Yellow cards": "Ammonizioni",
  "Red cards": "Espulsioni",
  "Free kicks": "Calci di punizione",
  "Throw-ins": "Rimesse laterali",
  "Goal kicks": "Rinvii dal fondo",
  Passes: "Passaggi",
  "Accurate passes": "Passaggi riusciti",
  "Long balls": "Lanci lunghi",
  Crosses: "Cross",
  "Final third entries": "Ingressi nell'ultimo terzo",
  "Final third phase": "Possesso nell'ultimo terzo",
  "Touches in penalty area": "Tocchi in area",
  "Fouled in final third": "Falli subiti nell'ultimo terzo",
  Tackles: "Contrasti",
  "Tackles won": "Contrasti vinti",
  "Total tackles": "Contrasti",
  Interceptions: "Intercetti",
  Recoveries: "Palloni recuperati",
  Clearances: "Respinte",
  "Errors lead to a shot": "Errori che portano al tiro",
  "Errors lead to a goal": "Errori che portano al gol",
  Duels: "Duelli vinti",
  "Ground duels": "Duelli a terra",
  "Aerial duels": "Duelli aerei",
  Dribbles: "Dribbling riusciti",
  "Dispossessed": "Palloni persi",
  "Goalkeeper saves": "Parate",
  "Total saves": "Parate",
  "Goals prevented": "Gol evitati",
  "Big saves": "Grandi parate",
  "High claims": "Uscite alte",
  Punches: "Respinte di pugno",
};
const GROUP_IT: Record<string, string> = { "Match overview": "Generale", Shots: "Tiri", Attack: "Attacco", Passes: "Passaggi", Duels: "Duelli", Defending: "Difesa", Goalkeeping: "Portiere" };

const PSTAT: [string, string][] = [
  ["minutesPlayed", "Minuti giocati"],
  ["goals", "Gol"],
  ["goalAssist", "Assist"],
  ["expectedGoals", "Gol attesi (xG)"],
  ["expectedAssists", "Assist attesi (xA)"],
  ["totalShots", "Tiri"],
  ["onTargetScoringAttempt", "Tiri in porta"],
  ["bigChanceCreated", "Grandi occasioni create"],
  ["keyPass", "Passaggi chiave"],
  ["totalPass", "Passaggi"],
  ["accuratePass", "Passaggi riusciti"],
  ["totalLongBalls", "Lanci lunghi"],
  ["accurateLongBalls", "Lanci lunghi riusciti"],
  ["totalCross", "Cross"],
  ["accurateCross", "Cross riusciti"],
  ["wonContest", "Dribbling riusciti"],
  ["touches", "Tocchi"],
  ["duelWon", "Duelli vinti"],
  ["duelLost", "Duelli persi"],
  ["aerialWon", "Duelli aerei vinti"],
  ["totalTackle", "Contrasti"],
  ["interceptionWon", "Intercetti"],
  ["totalClearance", "Respinte"],
  ["ballRecovery", "Palloni recuperati"],
  ["possessionLostCtrl", "Palloni persi"],
  ["fouls", "Falli commessi"],
  ["wasFouled", "Falli subiti"],
  ["saves", "Parate"],
  ["goalsPrevented", "Gol evitati"],
];
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));
const POS: Record<string, string> = { G: "G", D: "CD", M: "CM", F: "CF" };

function sofaPlayers(side: any): MatchPlayer[] {
  return ((side?.players ?? []) as any[]).map((x, i) => {
    const s = x.statistics ?? {};
    return {
      id: x.player?.id ? `s:${x.player.id}` : `x${i}`,
      name: x.player?.name ?? "?",
      short: x.player?.shortName?.split(" ").slice(-1)[0] ?? x.player?.name ?? "?",
      jersey: String(x.shirtNumber ?? x.jerseyNumber ?? ""),
      pos: POS[x.position ?? x.player?.position ?? ""] ?? x.position,
      place: x.substitute ? undefined : i + 1,
      lat: -i, // Sofascore elenca ogni linea da destra a sinistra
      photo: x.player?.id ? sofaPhoto(x.player.id) : undefined,
      starter: !x.substitute,
      goals: s.goals ?? 0,
      assists: s.goalAssist ?? 0,
      yellow: false,
      red: false,
      stats: PSTAT.filter(([k]) => typeof s[k] === "number" && s[k] > 0).map(([k, label]) => ({ label, value: fmt(s[k]) })),
      ...(typeof s.rating === "number" ? { rating: Math.round(s.rating * 10) / 10 } : {}),
      ...(x.substitute && s.minutesPlayed ? { subIn: "" } : {}),
    } as MatchPlayer;
  });
}

function mergeLineup(espn: MatchLineup | undefined, side: "home" | "away", sofa: any): MatchLineup | undefined {
  const sp = sofaPlayers(sofa?.[side]);
  if (!sp.length) return espn;
  if (!espn) return { side, formation: sofa[side].formation, starters: sp.filter((p) => p.starter), bench: sp.filter((p) => !p.starter) };
  const find = (p: MatchPlayer) => sp.find((q) => q.jersey && q.jersey === p.jersey) ?? sp.find((q) => norm(q.name) === norm(p.name) || norm(q.short) === norm(p.short));
  const up = (p: MatchPlayer): MatchPlayer => {
    const q = find(p);
    if (!q) return { ...p, rating: undefined };
    return { ...p, photo: q.photo, rating: q.rating, stats: q.stats.length ? q.stats : p.stats, goals: Math.max(p.goals, q.goals), assists: Math.max(p.assists, q.assists) };
  };
  return { ...espn, formation: espn.formation ?? sofa[side].formation, starters: espn.starters.map(up), bench: espn.bench.map(up) };
}

function momentumOf(graph: any): number[] | undefined {
  const pts: { minute: number; value: number }[] = graph?.graphPoints ?? [];
  if (!pts.length) return undefined;
  const last = Math.ceil(Math.max(...pts.map((p) => p.minute)));
  const arr = Array.from({ length: last + 1 }, () => 0);
  for (const p of pts) arr[Math.min(last, Math.round(p.minute))] = Math.max(-1, Math.min(1, p.value / 100));
  return arr;
}
function shotsOf(shotmap: any): MatchShot[] | undefined {
  const list: any[] = shotmap?.shotmap ?? [];
  if (!list.length) return undefined;
  const kind: Record<string, MatchShot["kind"]> = { goal: "gol", save: "porta", miss: "fuori", post: "fuori", block: "murato" };
  return list
    .map((s) => ({
      minute: (s.time ?? 0) + (s.addedTime ?? 0),
      side: s.isHome ? "home" : "away",
      kind: kind[s.shotType] ?? "fuori",
      player: s.player?.name,
      // Sofascore: x = distanza dalla porta attaccata (in % della lunghezza), y = posizione in larghezza
      ...(s.playerCoordinates ? { x: 1 - s.playerCoordinates.x / 100, y: s.playerCoordinates.y / 100 } : {}),
      ...(typeof s.xg === "number" ? { xg: Math.round(s.xg * 100) / 100 } : {}),
    }) as MatchShot)
    .sort((a, b) => a.minute - b.minute);
}
function statsOf(statistics: any): MatchDetail["stats"] | undefined {
  const all = (statistics?.statistics ?? []).find((p: any) => p.period === "ALL");
  const stats: MatchDetail["stats"] = [];
  for (const g of all?.groups ?? [])
    for (const it of g.statisticsItems ?? []) {
      const label = STAT_IT[it.name] ?? it.name;
      if (stats.some((x) => x.label === label)) continue;
      stats.push({ group: GROUP_IT[g.groupName] ?? g.groupName, label, home: String(it.home), away: String(it.away), hv: Number(it.homeValue) || 0, av: Number(it.awayValue) || 0 });
    }
  return stats.length ? stats : undefined;
}

const mins = (i: any) => `${i.time ?? ""}${i.addedTime ? `+${i.addedTime}` : ""}'`;
function eventsOf(incidents: any): MatchEvent[] {
  const out: MatchEvent[] = [];
  for (const i of ((incidents?.incidents ?? []) as any[]).slice().reverse()) {
    const side = i.isHome === undefined ? null : i.isHome ? "home" : "away";
    if (i.incidentType === "goal") {
      const kind: MatchEvent["kind"] = i.incidentClass === "penalty" ? "rigore" : i.incidentClass === "ownGoal" ? "autogol" : "gol";
      const who = i.player?.name ?? i.playerName;
      const label = kind === "rigore" ? "Rigore" : kind === "autogol" ? "Autogol" : "Gol";
      const score = i.homeScore !== undefined ? ` (${i.homeScore}-${i.awayScore})` : "";
      out.push({ minute: mins(i), kind, side, player: who, text: `${label}: ${who ?? ""}${i.assist1?.name ? `, assist ${i.assist1.name}` : ""}${score}` });
    } else if (i.incidentType === "card") {
      const red = i.incidentClass === "red" || i.incidentClass === "yellowRed";
      const who = i.player?.name ?? i.playerName;
      out.push({ minute: mins(i), kind: red ? "rosso" : "giallo", side, player: who, text: `${red ? (i.incidentClass === "yellowRed" ? "Doppia ammonizione" : "Espulsione") : "Ammonizione"}: ${who ?? ""}` });
    } else if (i.incidentType === "substitution") {
      out.push({ minute: mins(i), kind: "cambio", side, player: i.playerIn?.name, text: `Entra ${i.playerIn?.name ?? "?"}, esce ${i.playerOut?.name ?? "?"}` });
    } else if (i.incidentType === "inGamePenalty" && /miss/i.test(i.incidentClass ?? "")) {
      out.push({ minute: mins(i), kind: "altro", side, player: i.player?.name, text: `Rigore sbagliato: ${i.player?.name ?? ""}` });
    }
  }
  return out;
}

function lineupsFromSofa(lineups: any, events: MatchEvent[]): MatchLineup[] {
  return (["home", "away"] as const)
    .map((side) => {
      const sp = sofaPlayers(lineups?.[side]);
      for (const p of sp) {
        for (const e of events) {
          if (e.side !== side) continue;
          const m = /^Entra (.+), esce (.+)$/.exec(e.text);
          if (m && norm(m[1]) === norm(p.name)) p.subIn = e.minute;
          if (m && norm(m[2]) === norm(p.name)) p.subOut = e.minute;
          if (e.player && norm(e.player) === norm(p.name)) {
            if (e.kind === "giallo") p.yellow = true;
            if (e.kind === "rosso") p.red = true;
          }
        }
      }
      return { side, formation: lineups?.[side]?.formation, starters: sp.filter((p) => p.starter), bench: sp.filter((p) => !p.starter) } as MatchLineup;
    })
    .filter((l) => l.starters.length);
}

/** Scheda partita intera da Sofascore (id «s:123»). */
export async function sofaMatch(id: string): Promise<MatchDetail> {
  const n = id.replace(/^s:/, "");
  const ev = (await sofaGet(`event/${n}`))?.event;
  if (!ev) throw new Error("Partita non trovata");
  const parts = ["incidents", "lineups", "statistics", "graph", "shotmap", "h2h", "pregame-form", "managers"];
  const r = await Promise.allSettled(parts.map((p) => sofaGet(`event/${n}/${p}`)));
  const v = (k: string) => {
    const x = r[parts.indexOf(k)];
    return x.status === "fulfilled" ? x.value : null;
  };
  const sport = sportBySofa(ev.tournament?.category?.sport?.slug ?? "")?.key ?? "calcio";
  const comp = compOf(ev.tournament, sport);
  const type: string = ev.status?.type ?? "notstarted";
  const state: MatchDetail["state"] = type === "inprogress" ? "in" : type === "notstarted" ? "pre" : "post";
  const desc: string = ev.status?.description ?? "";
  const date = new Date(ev.startTimestamp * 1000).toISOString();
  const status =
    state === "pre"
      ? new Date(date).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" })
      : state === "in"
        ? ((sport === "calcio" ? liveMinute(ev, Date.now()) : null) ?? STATUS_IT[desc] ?? desc)
        : (STATUS_IT[desc] ?? "Finale");
  const show = state !== "pre" && type !== "postponed" && type !== "canceled";
  const side = (t: any, s: any, win: boolean) => ({
    id: `s:${t.id}`,
    name: t.name,
    logo: teamLogo(t.id),
    ...(show && (s?.display ?? s?.current) !== undefined ? { score: String(s.display ?? s.current) } : {}),
    ...(win ? { winner: true } : {}),
  });
  const events = eventsOf(v("incidents"));
  let h2h: PastGame[] = [];
  if (ev.customId) {
    try {
      const d = await sofaGet(`event/${ev.customId}/h2h/events`);
      h2h = ((d?.events ?? []) as any[])
        .filter((e) => e.id !== ev.id && e.status?.type === "finished")
        .slice(0, 10)
        .map((e) => ({ date: new Date(e.startTimestamp * 1000).toISOString(), home: e.homeTeam?.name, away: e.awayTeam?.name, score: `${e.homeScore?.display ?? e.homeScore?.current ?? ""}-${e.awayScore?.display ?? e.awayScore?.current ?? ""}`, competition: e.tournament?.name }));
    } catch {
      /* nessun precedente */
    }
  }
  const pf = v("pregame-form");
  const letter = (x: string): PastGame["result"] => (x === "W" ? "V" : x === "D" ? "N" : x === "L" ? "P" : undefined);
  const form = (["home", "away"] as const)
    .map((s) => ({ side: s, games: ((pf?.[s === "home" ? "homeTeam" : "awayTeam"]?.form ?? []) as string[]).map((x) => ({ date: "", home: "", away: "", score: "", result: letter(x) })) }))
    .filter((f) => f.games.length);
  const duel = v("h2h")?.teamDuel;
  let highlights: MatchDetail["highlights"] = [];
  if (state === "post") highlights = await sofaHighlights(id).catch(() => []);
  return {
    id,
    league: comp.id,
    compId: comp.id,
    sport,
    competition: comp.name,
    round: ev.roundInfo?.round ? `Giornata ${ev.roundInfo.round}` : ev.roundInfo?.name,
    date,
    state,
    status,
    home: side(ev.homeTeam, ev.homeScore, ev.winnerCode === 1),
    away: side(ev.awayTeam, ev.awayScore, ev.winnerCode === 2),
    venue: [ev.venue?.stadium?.name ?? ev.venue?.name, ev.venue?.city?.name].filter(Boolean).join(", ") || undefined,
    referee: ev.referee?.name,
    ...(ev.attendance ? { attendance: ev.attendance } : {}),
    events,
    stats: statsOf(v("statistics")) ?? [],
    lineups: lineupsFromSofa(v("lineups"), events).map((l) => ({ ...l, coach: v("managers")?.[l.side === "home" ? "homeManager" : "awayManager"]?.name })),
    momentum: momentumOf(v("graph")) ?? [],
    shots: shotsOf(v("shotmap")) ?? [],
    h2h,
    form,
    ...(duel ? { duel: { home: duel.homeWins ?? 0, away: duel.awayWins ?? 0, draws: duel.draws ?? 0 } } : {}),
    highlights,
    source: "sofascore",
    sofaId: ev.id,
    ...(comp.colors ? { theme: comp.colors } : {}),
    ...(ev.homeTeam?.teamColors?.primary && ev.awayTeam?.teamColors?.primary
      ? { colors: { home: pickColor(ev.homeTeam.teamColors), away: pickColor(ev.awayTeam.teamColors) } }
      : {}),
  };
}

/** Le parti di scheda partita che Sofascore fa meglio (per una partita ESPN). Lancia un errore se Sofascore non risponde o la partita non si trova. */
export async function sofaEnrich(m: MatchDetail): Promise<Partial<MatchDetail>> {
  const id = await findSofaEvent(m);
  if (!id) throw new Error("Partita non trovata su Sofascore");
  const [graph, lineups, shotmap, statistics] = await Promise.allSettled(["graph", "lineups", "shotmap", "statistics"].map((p) => sofaGet(`event/${id}/${p}`)));
  const val = (x: PromiseSettledResult<any>) => (x.status === "fulfilled" ? x.value : null);
  const out: Partial<MatchDetail> = { source: "sofascore" };
  const mo = momentumOf(val(graph));
  if (mo) out.momentum = mo;
  if (val(lineups)?.home) {
    const ls = (["home", "away"] as const).map((sd) => mergeLineup(m.lineups.find((l) => l.side === sd), sd, val(lineups))).filter((l): l is MatchLineup => !!l);
    if (ls.length) out.lineups = ls;
  }
  const sh = shotsOf(val(shotmap));
  if (sh) out.shots = sh;
  const st = statsOf(val(statistics));
  if (st) out.stats = st;
  if (m.state === "post") {
    const hl = await sofaHighlights(`s:${id}`).catch(() => []);
    if (hl.length) out.highlights = hl;
  }
  return out;
}

/** Colore di squadra leggibile su fondo chiaro: il primario, o il secondario se il primario è quasi bianco. */
function pickColor(c: { primary?: string; secondary?: string }): string {
  const light = (h?: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(h ?? "");
    if (!m) return true;
    const n = parseInt(m[1], 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 215;
  };
  if (!light(c.primary)) return c.primary!;
  if (!light(c.secondary)) return c.secondary!;
  return "#64748b";
}

export interface AvgPos {
  id: string;
  name: string;
  short: string;
  jersey?: string;
  x: number; // 0-100 dalla propria porta verso quella avversaria
  y: number; // 0-100 in larghezza
  sub: boolean;
}
/** Posizioni medie dei giocatori (Sofascore). */
export async function sofaAvgPositions(sofaId: number): Promise<{ home: AvgPos[]; away: AvgPos[] }> {
  const d = await sofaGet(`event/${sofaId}/average-positions`);
  const subs = new Set(((d?.substitutions ?? []) as any[]).map((x) => x.playerIn?.id));
  const map = (list: any[]): AvgPos[] =>
    (list ?? []).map((x) => ({
      id: `s:${x.player?.id}`,
      name: x.player?.name ?? "?",
      short: (x.player?.shortName ?? x.player?.name ?? "?").split(" ").slice(-1)[0],
      jersey: x.player?.jerseyNumber ?? x.shirtNumber,
      x: Number(x.averageX) || 0,
      y: Number(x.averageY) || 0,
      sub: subs.has(x.player?.id),
    }));
  return { home: map(d?.home), away: map(d?.away) };
}
/** Punti della heatmap di un giocatore (coordinate 0-100 come le posizioni medie). */
export async function sofaHeatmap(sofaId: number, playerId: string): Promise<{ x: number; y: number }[]> {
  const d = await sofaGet(`event/${sofaId}/player/${playerId.replace(/^s:/, "")}/heatmap`);
  return ((d?.heatmap ?? []) as any[]).map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }));
}
