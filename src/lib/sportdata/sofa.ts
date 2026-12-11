import { COMP_PRIORITY, STATUS_IT, ageOf, countryIt, liveMinute, sportBySofa, type Comp, type CompPage, type Ev, type Highlight, type PlayerPage, type PlayerStatRow, type TableX, type TeamPage, type TopList } from "./model";

/**
 * Sofascore (fonte non ufficiale, senza API pubblica). Le richieste partono SOLO dal browser di chi usa
 * l'hub, mai dal server: niente Referer (referrerPolicy "no-referrer"), al massimo 4 alla volta,
 * in cache, e con pause crescenti se Sofascore risponde 403 o 429. Se non risponde, chi chiama passa a ESPN.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON esterno non documentato */

const API = "https://www.sofascore.com/api/v1/";
const IMG = "https://img.sofascore.com/api/v1/";
export const teamLogo = (id: number | string) => `${IMG}team/${id}/image`;
export const compLogo = (id: number | string) => `${IMG}unique-tournament/${id}/image`;
export const playerPhoto = (id: number | string) => `${IMG}player/${id}/image`;

let downUntil = 0;
export function sofaDown() {
  return Date.now() < downUntil;
}

/* al massimo 4 richieste insieme */
const MAX = 4;
let running = 0;
const queue: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX) await new Promise<void>((r) => queue.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    queue.shift()?.();
  }
}

/* cache: la stessa richiesta non si ripete finché è valida; errori e risposte vuote non restano */
const cache = new Map<string, { at: number; ttl: number; p: Promise<any> }>();
function once<T>(key: string, fn: () => Promise<T>, ttl: number): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.p;
  const p = fn().then(
    (v) => {
      if (v === null || v === undefined) cache.delete(key);
      return v;
    },
    (e) => {
      cache.delete(key);
      throw e;
    },
  );
  cache.set(key, { at: Date.now(), ttl, p });
  return p;
}
const ttlOf = (path: string) => (/^event\/|scheduled-events/.test(path) ? 25_000 : /^player\//.test(path) ? 3_600_000 : 600_000);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function sofaGet(path: string): Promise<any> {
  return once(
    path,
    () =>
      slot(async () => {
        if (sofaDown()) throw new Error("Sofascore non risponde");
        const pauses = [800, 2000, 4500]; // 403 e 429: si riprova con pause crescenti
        for (let i = 0; ; i++) {
          let r: Response;
          try {
            r = await fetch(API + path, { referrerPolicy: "no-referrer", credentials: "omit" });
          } catch {
            downUntil = Date.now() + 60_000; // rete o CORS: per un minuto si usa la riserva
            throw new Error("Sofascore non risponde");
          }
          if (r.ok) return r.json();
          if (r.status === 404) throw new Error("Non trovato");
          if ((r.status === 403 || r.status === 429) && i < pauses.length) {
            await wait(pauses[i]);
            continue;
          }
          downUntil = Date.now() + 60_000;
          throw new Error(`Sofascore non risponde (${r.status})`);
        }
      }),
    ttlOf(path),
  );
}

/* ---------- mappatura ---------- */

export function compOf(t: any, sportKey: string): Comp {
  const ut = t?.uniqueTournament ?? t;
  const id = `s:${ut?.id ?? t?.id}`;
  return {
    id,
    name: ut?.name ?? t?.name ?? "?",
    country: countryIt(t?.category?.name ?? ut?.category?.name, t?.category?.alpha2 ?? ut?.category?.alpha2),
    flag: (t?.category?.alpha2 ?? ut?.category?.alpha2 ?? t?.category?.flag)?.toLowerCase(),
    logo: ut?.id ? compLogo(ut.id) : undefined,
    sport: sportKey,
    priority: COMP_PRIORITY[id] ?? ut?.priority ?? t?.priority ?? 0,
    ...(ut?.primaryColorHex ? { colors: { primary: ut.primaryColorHex, secondary: ut.secondaryColorHex ?? ut.primaryColorHex } } : {}),
  };
}

const sc = (s: any) => (s?.display ?? s?.current) as number | undefined;

export function evOf(e: any, now = Date.now()): Ev {
  const sport = sportBySofa(e.tournament?.category?.sport?.slug ?? "")?.key ?? "calcio";
  const type: string = e.status?.type ?? "notstarted";
  const state: Ev["state"] = type === "inprogress" ? "in" : type === "notstarted" ? "pre" : "post";
  const desc: string = e.status?.description ?? "";
  const time = new Date(e.startTimestamp * 1000).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  let status = time;
  if (state === "in") status = (sport === "calcio" ? liveMinute(e, now) : null) ?? STATUS_IT[desc] ?? desc ?? "In corso";
  else if (state === "post") status = STATUS_IT[desc] ?? (type === "finished" ? "Finale" : desc);
  const showScore = state !== "pre" && type !== "postponed" && type !== "canceled";
  const side = (t: any, s: any, win: boolean) => ({
    id: `s:${t?.id}`,
    name: t?.name ?? "?",
    short: t?.shortName,
    logo: t?.id ? teamLogo(t.id) : undefined,
    ...(showScore && sc(s) !== undefined ? { score: String(sc(s)) } : {}),
    ...(win ? { winner: true } : {}),
  });
  return {
    id: `s:${e.id}`,
    sport,
    comp: compOf(e.tournament, sport),
    date: new Date(e.startTimestamp * 1000).toISOString(),
    state,
    status,
    home: side(e.homeTeam, e.homeScore, e.winnerCode === 1),
    away: side(e.awayTeam, e.awayScore, e.winnerCode === 2),
    ...(e.roundInfo?.round ? { round: `Giornata ${e.roundInfo.round}` } : e.roundInfo?.name ? { round: e.roundInfo.name } : {}),
  };
}

export const num = (id: string) => id.replace(/^s:/, "");

/* ---------- chiamate ---------- */

export async function sofaDay(sofaSlug: string, date: string): Promise<Ev[]> {
  const d = await sofaGet(`sport/${sofaSlug}/scheduled-events/${date}`);
  const now = Date.now();
  // Sofascore restituisce anche partite di giorni vicini (fuso orario): si tengono solo quelle del giorno a Roma
  return ((d?.events ?? []) as any[])
    .map((e) => evOf(e, now))
    .filter((e) => new Date(e.date).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }) === date);
}

export async function sofaTeam(id: string): Promise<TeamPage> {
  const n = num(id);
  const [info, next, last, players, comps] = await Promise.allSettled([
    sofaGet(`team/${n}`),
    sofaGet(`team/${n}/events/next/0`),
    sofaGet(`team/${n}/events/last/0`),
    sofaGet(`team/${n}/players`),
    sofaGet(`team/${n}/unique-tournaments`),
  ]);
  if (info.status !== "fulfilled") throw new Error("Squadra non trovata");
  const t = info.value.team;
  const sport = sportBySofa(t.sport?.slug ?? "")?.key ?? "calcio";
  const val = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : null) as any;
  return {
    team: { id, name: t.name, short: t.shortName, logo: teamLogo(n), country: countryIt(t.country?.name, t.country?.alpha2), venue: t.venue?.stadium?.name ?? t.venue?.name, manager: t.manager?.name, sport },
    next: ((val(next)?.events ?? []) as any[]).map((e) => evOf(e)).slice(0, 10),
    last: ((val(last)?.events ?? []) as any[]).map((e) => evOf(e)).reverse().slice(0, 10),
    comps: ((val(comps)?.uniqueTournaments ?? []) as any[]).map((u) => compOf({ uniqueTournament: u, category: u.category }, sport)),
    players: ((val(players)?.players ?? []) as any[]).map((p) => ({
      id: `s:${p.player.id}`,
      name: p.player.name,
      pos: p.player.position,
      number: p.player.jerseyNumber ?? p.player.shirtNumber,
      country: countryIt(p.player.country?.name, p.player.country?.alpha2),
      age: ageOf(p.player.dateOfBirthTimestamp),
      photo: playerPhoto(p.player.id),
    })),
    src: "s",
  };
}

const TOP: [string, string, (s: any) => string][] = [
  ["goals", "Gol", (s) => String(s.goals ?? "")],
  ["assists", "Assist", (s) => String(s.assists ?? "")],
  ["goalsAssistsSum", "Gol + assist", (s) => String(s.goalsAssistsSum ?? "")],
  ["rating", "Voto medio", (s) => (s.rating ? Number(s.rating).toFixed(2) : "")],
  ["expectedGoals", "Gol attesi (xG)", (s) => (s.expectedGoals ? Number(s.expectedGoals).toFixed(2) : "")],
  ["bigChancesCreated", "Grandi occasioni create", (s) => String(s.bigChancesCreated ?? "")],
  ["keyPasses", "Passaggi chiave", (s) => String(s.keyPasses ?? "")],
  ["successfulDribbles", "Dribbling riusciti", (s) => String(s.successfulDribbles ?? "")],
  ["tackles", "Contrasti", (s) => String(s.tackles ?? "")],
  ["interceptions", "Intercetti", (s) => String(s.interceptions ?? "")],
  ["cleanSheet", "Porta inviolata", (s) => String(s.cleanSheet ?? "")],
  ["saves", "Parate", (s) => String(s.saves ?? "")],
  ["yellowCards", "Ammonizioni", (s) => String(s.yellowCards ?? "")],
  ["redCards", "Espulsioni", (s) => String(s.redCards ?? "")],
  // basket
  ["points", "Punti", (s) => String(s.points ?? "")],
  ["rebounds", "Rimbalzi", (s) => String(s.rebounds ?? "")],
  ["assistsBasket", "Assist", (s) => String(s.assists ?? "")],
];

function tablesOf(d: any): TableX[] {
  return ((d?.standings ?? []) as any[]).map((t) => ({
    name: t.name ?? t.tournament?.name ?? "Classifica",
    rows: ((t.rows ?? []) as any[]).map((r) => ({
      rank: r.position,
      team: { id: `s:${r.team.id}`, name: r.team.name, short: r.team.shortName, logo: teamLogo(r.team.id) },
      played: r.matches ?? 0,
      win: r.wins ?? 0,
      draw: r.draws ?? 0,
      loss: r.losses ?? 0,
      gf: r.scoresFor ?? 0,
      ga: r.scoresAgainst ?? 0,
      diff: (r.scoresFor ?? 0) - (r.scoresAgainst ?? 0),
      points: r.points ?? 0,
      ...(r.percentage !== undefined ? { pct: String(r.percentage) } : {}),
      ...(r.promotion?.text ? { zone: { color: zoneColor(r.promotion.text), label: zoneIt(r.promotion.text) } } : {}),
    })),
  }));
}
// l'ordine conta: le voci più specifiche prima. I colori definitivi li sceglie la tabella, uno per zona.
const ZONES: [RegExp, string, string][] = [
  [/champions league.*qualif|qualif.*champions league/i, "Preliminari Champions League", "#60a5fa"],
  [/champions league/i, "Champions League", "#2563eb"],
  [/europa league.*qualif|qualif.*europa league/i, "Preliminari Europa League", "#fb923c"],
  [/europa league/i, "Europa League", "#ea580c"],
  [/conference/i, "Conference League", "#16a34a"],
  [/relegation.*playoff|playoff.*relegation/i, "Spareggio retrocessione", "#f87171"],
  [/relegation/i, "Retrocessione", "#dc2626"],
  [/round of 16|ottavi/i, "Ottavi di finale", "#2563eb"],
  [/promotion.*playoff|playoff.*promotion/i, "Play-off promozione", "#7c3aed"],
  [/promotion/i, "Promozione", "#16a34a"],
  [/knockout|playoffs?/i, "Spareggi / play-off", "#ea580c"],
];
const zoneIt = (t: string) => ZONES.find(([r]) => r.test(t))?.[1] ?? t;
const zoneColor = (t: string) => ZONES.find(([r]) => r.test(t))?.[2] ?? "#64748b";

export async function sofaComp(id: string, season?: string): Promise<CompPage> {
  const n = num(id);
  const [info, seasons] = await Promise.all([sofaGet(`unique-tournament/${n}`), sofaGet(`unique-tournament/${n}/seasons`)]);
  const ut = info.uniqueTournament;
  const sport = sportBySofa(ut.category?.sport?.slug ?? "")?.key ?? "calcio";
  const ss = ((seasons?.seasons ?? []) as any[]).map((s) => ({ id: String(s.id), name: s.name ?? s.year }));
  const sid = season ?? ss[0]?.id;
  const comp = compOf({ uniqueTournament: ut, category: ut.category }, sport);
  if (!sid) return { comp, seasons: ss, tables: [], last: [], next: [], top: [], src: "s" };
  const [st, last, next, top] = await Promise.allSettled([
    sofaGet(`unique-tournament/${n}/season/${sid}/standings/total`),
    sofaGet(`unique-tournament/${n}/season/${sid}/events/last/0`),
    sofaGet(`unique-tournament/${n}/season/${sid}/events/next/0`),
    sofaGet(`unique-tournament/${n}/season/${sid}/top-players/overall`),
  ]);
  const val = (r: PromiseSettledResult<any>) => (r.status === "fulfilled" ? r.value : null);
  const tp = val(top)?.topPlayers ?? {};
  const lists: TopList[] = [];
  for (const [key, label, fmt] of TOP) {
    const src = key === "assistsBasket" ? (sport === "basket" ? tp.assists : null) : key === "assists" && sport === "basket" ? null : tp[key];
    if (!Array.isArray(src) || !src.length) continue;
    lists.push({
      key,
      label,
      rows: src.slice(0, 20).map((x: any) => ({
        player: { id: `s:${x.player?.id}`, name: x.player?.name, logo: x.player?.id ? playerPhoto(x.player.id) : undefined },
        team: x.team ? { id: `s:${x.team.id}`, name: x.team.shortName ?? x.team.name, logo: teamLogo(x.team.id) } : undefined,
        value: fmt(x.statistics ?? {}),
        extra: x.statistics?.appearances ? `${x.statistics.appearances} presenze` : undefined,
      })),
    });
  }
  return {
    comp,
    seasons: ss,
    season: sid,
    tables: tablesOf(val(st)),
    last: ((val(last)?.events ?? []) as any[]).map((e) => evOf(e)).reverse().slice(0, 20),
    next: ((val(next)?.events ?? []) as any[]).map((e) => evOf(e)).slice(0, 20),
    top: lists,
    src: "s",
  };
}

const PSTATS: [string, string][] = [
  ["appearances", "Presenze"],
  ["matchesStarted", "Da titolare"],
  ["minutesPlayed", "Minuti giocati"],
  ["rating", "Voto medio"],
  ["goals", "Gol"],
  ["assists", "Assist"],
  ["expectedGoals", "Gol attesi (xG)"],
  ["expectedAssists", "Assist attesi (xA)"],
  ["totalShots", "Tiri"],
  ["shotsOnTarget", "Tiri in porta"],
  ["bigChancesCreated", "Grandi occasioni create"],
  ["bigChancesMissed", "Grandi occasioni sprecate"],
  ["keyPasses", "Passaggi chiave"],
  ["accuratePassesPercentage", "Precisione passaggi %"],
  ["successfulDribbles", "Dribbling riusciti"],
  ["tackles", "Contrasti"],
  ["interceptions", "Intercetti"],
  ["clearances", "Respinte"],
  ["totalDuelsWonPercentage", "Duelli vinti %"],
  ["aerialDuelsWon", "Duelli aerei vinti"],
  ["saves", "Parate"],
  ["cleanSheet", "Porta inviolata"],
  ["goalsConceded", "Gol subiti"],
  ["penaltySave", "Rigori parati"],
  ["yellowCards", "Ammonizioni"],
  ["redCards", "Espulsioni"],
  ["points", "Punti"],
  ["rebounds", "Rimbalzi"],
];
const POS_IT: Record<string, string> = { G: "Portiere", D: "Difensore", M: "Centrocampista", F: "Attaccante" };

export async function sofaPlayer(id: string, pick?: { comp: string; season: string }): Promise<PlayerPage> {
  const n = num(id);
  const [info, seasons, last] = await Promise.allSettled([sofaGet(`player/${n}`), sofaGet(`player/${n}/statistics/seasons`), sofaGet(`player/${n}/events/last/0`)]);
  if (info.status !== "fulfilled") throw new Error("Giocatore non trovato");
  const p = info.value.player;
  const sport = sportBySofa(p.team?.sport?.slug ?? "")?.key ?? "calcio";
  const list: PlayerPage["seasons"] = [];
  if (seasons.status === "fulfilled")
    for (const u of (seasons.value?.uniqueTournamentSeasons ?? []) as any[])
      for (const s of (u.seasons ?? []) as any[]) list.push({ comp: compOf({ uniqueTournament: u.uniqueTournament, category: u.uniqueTournament?.category }, sport), season: { id: String(s.id), name: s.name ?? s.year } });
  const chosen = pick ? list.find((x) => x.comp.id === pick.comp && x.season.id === pick.season) : list[0];
  let stats: PlayerPage["stats"] = [];
  if (chosen) {
    try {
      const d = await sofaGet(`player/${n}/unique-tournament/${num(chosen.comp.id)}/season/${chosen.season.id}/statistics/overall`);
      const s = d?.statistics ?? {};
      stats = PSTATS.filter(([k]) => typeof s[k] === "number" && (s[k] > 0 || k === "goals")).map(([k, label]) => ({ label, value: Number.isInteger(s[k]) ? String(s[k]) : Number(s[k]).toFixed(2) }));
    } catch {
      /* statistiche non disponibili per questa stagione */
    }
  }
  const mv = p.proposedMarketValueRaw ?? p.proposedMarketValue;
  return {
    player: {
      id,
      name: p.name,
      short: p.shortName,
      logo: playerPhoto(n),
      team: p.team ? { id: `s:${p.team.id}`, name: p.team.name, logo: teamLogo(p.team.id) } : undefined,
      pos: POS_IT[p.position] ?? p.position,
      number: p.jerseyNumber ?? p.shirtNumber,
      country: countryIt(p.country?.name, p.country?.alpha2),
      age: ageOf(p.dateOfBirthTimestamp),
      height: p.height,
      foot: p.preferredFoot === "Right" ? "Destro" : p.preferredFoot === "Left" ? "Sinistro" : p.preferredFoot === "Both" ? "Ambidestro" : undefined,
      value: typeof mv === "object" && mv?.value ? `${Math.round(mv.value / 100000) / 10} mln ${mv.currency === "EUR" ? "€" : mv.currency ?? ""}` : undefined,
    },
    seasons: list,
    stats,
    statsOf: chosen ? `${chosen.comp.name} ${chosen.season.name}` : undefined,
    last: last.status === "fulfilled" ? ((last.value?.events ?? []) as any[]).map((e) => evOf(e)).reverse().slice(0, 10) : [],
    src: "s",
  };
}

const ytId = (u: string) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(u)?.[1];

export async function sofaHighlights(id: string): Promise<Highlight[]> {
  const d = await sofaGet(`event/${num(id)}/highlights`);
  return ((d?.highlights ?? []) as any[])
    .filter((h) => h.url)
    .map((h) => ({ title: h.title ?? "Highlights", subtitle: h.subtitle, url: h.url, thumb: h.thumbnailUrl, youtube: ytId(h.url) }))
    .sort((a, b) => Number(!!b.youtube) - Number(!!a.youtube));
}

/** Tabella statistiche giocatori di una competizione, ordinabile (come la pagina «Statistiche» di Sofascore). */
export async function sofaCompStats(id: string, season: string, order = "-rating", offset = 0): Promise<{ rows: PlayerStatRow[]; pages: number }> {
  const fields = "rating,appearances,minutesPlayed,goals,assists,expectedGoals";
  const d = await sofaGet(`unique-tournament/${num(id)}/season/${season}/statistics?limit=50&offset=${offset}&order=${order}&accumulation=total&fields=${fields}`);
  return {
    pages: d?.pages ?? 1,
    rows: ((d?.results ?? []) as any[]).map((x) => ({
      player: { id: `s:${x.player?.id}`, name: x.player?.name ?? "?", logo: x.player?.id ? playerPhoto(x.player.id) : undefined },
      team: x.team ? { id: `s:${x.team.id}`, name: x.team.shortName ?? x.team.name, logo: teamLogo(x.team.id) } : undefined,
      rating: x.rating,
      appearances: x.appearances,
      minutesPlayed: x.minutesPlayed,
      goals: x.goals,
      assists: x.assists,
      expectedGoals: x.expectedGoals,
    })),
  };
}

/** Video della competizione (highlights ufficiali). */
export async function sofaCompMedia(id: string): Promise<Highlight[]> {
  const d = await sofaGet(`unique-tournament/${num(id)}/media`);
  return ((d?.media ?? []) as any[])
    .filter((h) => h.url)
    .map((h) => ({ title: h.title ?? "Video", subtitle: h.subtitle, url: h.url, thumb: h.thumbnailUrl, youtube: ytId(h.url) }));
}
