import { teamColorsOf, usDetail, venueOf } from "./espn-us";
import type { MatchDetail, MatchEvent, MatchLineup, MatchPlayer, MatchShot, PastGame } from "@/lib/sport";

/**
 * Trasforma il «summary» di ESPN in una scheda partita completa:
 * cronaca, statistiche a gruppi, formazioni con statistiche e voto stimato,
 * momentum (pressione offensiva calcolata dalla cronaca), tiri, precedenti e forma.
 * ESPN cambia spesso la forma dei dati: ogni campo è letto con prudenza.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON esterno, letto campo per campo */

type Side = "home" | "away";
type Base = Pick<MatchDetail, "state" | "home" | "away">;

const n = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : parseFloat(String(v ?? "")) || 0);
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
/** «90'+3'» → 93 */
export const minuteOf = (s: string | undefined) => {
  const m = /(\d+)'?\s*(?:\+\s*(\d+))?/.exec(s ?? "");
  return m ? n(m[1]) + n(m[2]) : 0;
};

/* ---------- statistiche di squadra ---------- */

const STATS_SOCCER: Record<string, [string, string]> = {
  possessionPct: ["Generale", "Possesso palla"],
  totalShots: ["Generale", "Tiri totali"],
  shotsOnTarget: ["Generale", "Tiri in porta"],
  blockedShots: ["Generale", "Tiri respinti"],
  wonCorners: ["Generale", "Calci d'angolo"],
  offsides: ["Generale", "Fuorigioco"],
  saves: ["Generale", "Parate"],
  penaltyKickGoals: ["Generale", "Rigori segnati"],
  totalPasses: ["Passaggi", "Passaggi"],
  accuratePasses: ["Passaggi", "Passaggi riusciti"],
  passPct: ["Passaggi", "Precisione passaggi"],
  totalCrosses: ["Passaggi", "Cross"],
  accurateCrosses: ["Passaggi", "Cross riusciti"],
  totalLongBalls: ["Passaggi", "Lanci lunghi"],
  accurateLongBalls: ["Passaggi", "Lanci lunghi riusciti"],
  totalTackles: ["Difesa", "Contrasti"],
  effectiveTackles: ["Difesa", "Contrasti vinti"],
  interceptions: ["Difesa", "Intercetti"],
  totalClearance: ["Difesa", "Respinte"],
  foulsCommitted: ["Disciplina", "Falli"],
  yellowCards: ["Disciplina", "Ammonizioni"],
  redCards: ["Disciplina", "Espulsioni"],
};

/** Basket: tiro, rimbalzi, gioco, difesa. */
const STATS_BASKET: Record<string, [string, string]> = {
  "fieldGoalsMade-fieldGoalsAttempted": ["Tiro", "Tiri dal campo"],
  fieldGoalPct: ["Tiro", "% tiri dal campo"],
  "threePointFieldGoalsMade-threePointFieldGoalsAttempted": ["Tiro", "Tiri da 3"],
  threePointFieldGoalPct: ["Tiro", "% tiri da 3"],
  "freeThrowsMade-freeThrowsAttempted": ["Tiro", "Tiri liberi"],
  freeThrowPct: ["Tiro", "% tiri liberi"],
  pointsInPaint: ["Tiro", "Punti in area"],
  fastBreakPoints: ["Tiro", "Punti in contropiede"],
  turnoverPoints: ["Tiro", "Punti da palle perse"],
  totalRebounds: ["Rimbalzi", "Rimbalzi"],
  offensiveRebounds: ["Rimbalzi", "Rimbalzi offensivi"],
  defensiveRebounds: ["Rimbalzi", "Rimbalzi difensivi"],
  assists: ["Gioco", "Assist"],
  turnovers: ["Gioco", "Palle perse"],
  totalTurnovers: ["Gioco", "Palle perse totali"],
  largestLead: ["Gioco", "Vantaggio massimo"],
  leadChanges: ["Gioco", "Cambi di guida"],
  leadPercentage: ["Gioco", "% del tempo in vantaggio"],
  steals: ["Difesa", "Palle rubate"],
  blocks: ["Difesa", "Stoppate"],
  fouls: ["Disciplina", "Falli"],
  technicalFouls: ["Disciplina", "Falli tecnici"],
  flagrantFouls: ["Disciplina", "Falli flagranti"],
};
/** Football americano: attacco, passaggi, corse, situazioni, disciplina. */
const STATS_NFL: Record<string, [string, string]> = {
  totalYards: ["Attacco", "Yard totali"],
  totalOffensivePlays: ["Attacco", "Azioni offensive"],
  yardsPerPlay: ["Attacco", "Yard per azione"],
  totalDrives: ["Attacco", "Drive"],
  possessionTime: ["Attacco", "Possesso"],
  firstDowns: ["Primi down", "Primi down"],
  firstDownsPassing: ["Primi down", "Su passaggio"],
  firstDownsRushing: ["Primi down", "Su corsa"],
  firstDownsPenalty: ["Primi down", "Su penalità"],
  netPassingYards: ["Passaggi", "Yard su passaggio"],
  completionAttempts: ["Passaggi", "Completati/tentati"],
  yardsPerPass: ["Passaggi", "Yard per passaggio"],
  interceptions: ["Passaggi", "Intercetti subiti"],
  sacksYardsLost: ["Passaggi", "Sack subiti (yard perse)"],
  rushingYards: ["Corse", "Yard su corsa"],
  rushingAttempts: ["Corse", "Corse"],
  yardsPerRushAttempt: ["Corse", "Yard per corsa"],
  thirdDownEff: ["Situazioni", "Conversioni al 3° down"],
  fourthDownEff: ["Situazioni", "Conversioni al 4° down"],
  redZoneAttempts: ["Situazioni", "Red zone (segnati/tentativi)"],
  turnovers: ["Situazioni", "Palle perse"],
  fumblesLost: ["Situazioni", "Fumble persi"],
  defensiveTouchdowns: ["Situazioni", "Touchdown difensivi"],
  totalPenaltiesYards: ["Disciplina", "Penalità (yard)"],
};
/** Hockey e baseball: quello che c'è, senza gruppi elaborati. */
const STATS_OTHER: Record<string, [string, string]> = {
  shotsTotal: ["Generale", "Tiri"],
  hits: ["Generale", "Valide / hit"],
  blockedShots: ["Generale", "Tiri bloccati"],
  faceoffsWon: ["Generale", "Ingaggi vinti"],
  faceoffPercent: ["Generale", "% ingaggi"],
  powerPlayGoals: ["Generale", "Gol in superiorità"],
  penaltyMinutes: ["Disciplina", "Minuti di penalità"],
  giveaways: ["Generale", "Palle perse"],
  takeaways: ["Generale", "Palle recuperate"],
  runs: ["Generale", "Punti"],
  errors: ["Generale", "Errori"],
  homeRuns: ["Generale", "Fuoricampo"],
  strikeouts: ["Generale", "Strikeout"],
  walks: ["Generale", "Basi su ball"],
};

function statValue(name: string, s: any): { text: string; num: number } {
  const raw = s?.displayValue ?? s?.value;
  if (/Pct$/.test(name)) {
    let v = n(raw);
    if (v > 0 && v <= 1 && !/%/.test(String(raw))) v *= 100;
    return { text: `${Math.round(v * 10) / 10}%`, num: v };
  }
  return { text: String(raw ?? ""), num: n(raw) };
}

export function teamStats(d: any, base: Base, sport = "soccer"): MatchDetail["stats"] {
  const STATS = sport === "basketball" ? STATS_BASKET : sport === "football" ? STATS_NFL : sport === "soccer" ? STATS_SOCCER : STATS_OTHER;
  const bt: any[] = d?.boxscore?.teams ?? [];
  const hb = bt.find((t) => t.homeAway === "home" || t.team?.id === base.home.id);
  const ab = bt.find((t) => t.homeAway === "away" || t.team?.id === base.away.id);
  const out: MatchDetail["stats"] = [];
  for (const s of hb?.statistics ?? []) {
    const meta = STATS[s.name];
    const o = ab?.statistics?.find((x: any) => x.name === s.name);
    if (s.displayValue === undefined && s.value !== undefined) s.displayValue = String(s.value);
    if (!meta || !o || s.displayValue === undefined) continue;
    const h = statValue(s.name, s);
    const a = statValue(s.name, o);
    out.push({ group: meta[0], label: meta[1], home: h.text, away: a.text, hv: h.num, av: a.num });
  }
  const order = Object.keys(STATS).map((k) => STATS[k][1]);
  return out.sort((x, y) => order.indexOf(x.label) - order.indexOf(y.label));
}

/* ---------- cronaca ---------- */

export function eventKind(t: string): MatchEvent["kind"] | null {
  const s = t.toLowerCase();
  if (/own.?goal/.test(s)) return "autogol";
  if (/penalty.*(scored|goal)|penalty---scored/.test(s)) return "rigore";
  if (/goal/.test(s)) return "gol";
  if (/red|second.?yellow/.test(s)) return "rosso";
  if (/yellow/.test(s)) return "giallo";
  if (/substitution/.test(s)) return "cambio";
  if (/penalty.*(missed|saved)/.test(s)) return "altro";
  return null;
}
const KIND_IT: Record<MatchEvent["kind"], string> = { gol: "Gol", rigore: "Rigore", autogol: "Autogol", giallo: "Ammonizione", rosso: "Espulsione", cambio: "Sostituzione", altro: "Rigore sbagliato" };

export function keyEvents(d: any, sideOf: (id?: string) => Side | null): MatchEvent[] {
  const events: MatchEvent[] = [];
  for (const k of d?.keyEvents ?? []) {
    const kind = eventKind(`${k.type?.type ?? ""} ${k.type?.text ?? ""}`);
    if (!kind) continue;
    const names = ((k.participants ?? []) as any[]).map((p) => p.athlete?.displayName).filter(Boolean) as string[];
    // ESPN scrive «X replaces Y»: X entra, Y esce
    const sub = /([^.,]+?) replaces ([^.,]+)/.exec(k.text ?? "");
    const text =
      kind === "cambio"
        ? sub
          ? `Entra ${sub[1].trim()}, esce ${sub[2].trim()}`
          : names.length
            ? `Cambio: ${names.join(" ⇄ ")}`
            : KIND_IT[kind]
        : names.length
          ? `${KIND_IT[kind]}: ${names[0]}`
          : KIND_IT[kind];
    events.push({ minute: k.clock?.displayValue ?? "", kind, text, side: sideOf(k.team?.id), player: sub ? sub[1].trim() : names[0] });
  }
  return events;
}

/* ---------- formazioni ---------- */

const PSTAT: Record<string, string> = {
  totalGoals: "Gol",
  goalAssists: "Assist",
  totalShots: "Tiri",
  shotsOnTarget: "Tiri in porta",
  saves: "Parate",
  goalsConceded: "Gol subiti",
  foulsCommitted: "Falli commessi",
  foulsSuffered: "Falli subiti",
  offsides: "Fuorigioco",
  yellowCards: "Ammonizioni",
  redCards: "Espulsioni",
  ownGoals: "Autogol",
};

const surname = (name: string) => {
  const p = name.trim().split(/\s+/);
  return p.length > 1 ? p.slice(1).join(" ") : name;
};

/** Voto indicativo calcolato dall'hub con le statistiche disponibili (non è il voto di un giornale né di Sofascore). */
export function rating(p: MatchPlayer, st: Record<string, number>, teamResult: number): number {
  let r = p.starter ? 6.5 : 6.4;
  r += 1.0 * st.totalGoals + 0.7 * st.goalAssists + 0.25 * st.shotsOnTarget + 0.08 * Math.max(0, st.totalShots - st.shotsOnTarget);
  r += 0.3 * st.saves - 0.25 * Math.max(0, st.goalsConceded - 1) - 1.0 * st.ownGoals;
  r += -0.5 * st.yellowCards - 1.5 * st.redCards - 0.06 * st.foulsCommitted + 0.05 * st.foulsSuffered - 0.05 * st.offsides;
  r += 0.3 * teamResult;
  return Math.round(Math.min(10, Math.max(3, r)) * 10) / 10;
}

export function lineups(d: any, base: Base, events: MatchEvent[]): MatchLineup[] {
  const subs = new Map<string, { in?: string; out?: string }>();
  for (const e of events) {
    const m = /^Entra (.+), esce (.+)$/.exec(e.text);
    if (!m) continue;
    subs.set(norm(m[1]), { ...subs.get(norm(m[1])), in: e.minute });
    subs.set(norm(m[2]), { ...subs.get(norm(m[2])), out: e.minute });
  }
  const hs = n(base.home.score);
  const as = n(base.away.score);
  const played = base.state !== "pre";
  return ((d?.rosters ?? []) as any[])
    .filter((r) => r.homeAway === "home" || r.homeAway === "away")
    .map((r): MatchLineup => {
      const side = r.homeAway as Side;
      const res = !played || base.state === "in" ? 0 : Math.sign(side === "home" ? hs - as : as - hs);
      const players: MatchPlayer[] = ((r.roster ?? []) as any[]).map((x) => {
        const name: string = x.athlete?.displayName ?? x.athlete?.fullName ?? "?";
        const st: Record<string, number> = {};
        for (const k of Object.keys(PSTAT)) st[k] = 0;
        for (const s of (x.stats ?? []) as any[]) if (s?.name in st) st[s.name] = n(s.value ?? s.displayValue);
        const sb = subs.get(norm(name));
        const p: MatchPlayer = {
          id: String(x.athlete?.id ?? name),
          name,
          short: x.athlete?.lastName || surname(name),
          jersey: x.jersey,
          pos: x.position?.abbreviation,
          place: n(x.formationPlace) || undefined,
          photo: x.athlete?.headshot?.href,
          starter: !!x.starter,
          ...(sb?.in || x.subbedIn ? { subIn: sb?.in ?? "" } : {}),
          ...(sb?.out || x.subbedOut ? { subOut: sb?.out ?? "" } : {}),
          goals: st.totalGoals,
          assists: st.goalAssists,
          yellow: st.yellowCards > 0,
          red: st.redCards > 0,
          stats: Object.entries(PSTAT)
            .filter(([k]) => st[k] > 0)
            .map(([k, label]) => ({ label, value: String(st[k]) })),
        };
        if (played && (p.starter || p.subIn !== undefined) && (x.stats ?? []).length) p.rating = rating(p, st, res);
        return p;
      });
      // gol e cartellini dalla cronaca, se le statistiche individuali mancano
      for (const e of events) {
        const pl = e.player && players.find((p) => norm(p.name) === norm(e.player!));
        if (!pl || e.side !== side) continue;
        if ((e.kind === "gol" || e.kind === "rigore") && !pl.goals) pl.goals = events.filter((x) => (x.kind === "gol" || x.kind === "rigore") && x.player === e.player).length;
        if (e.kind === "giallo") pl.yellow = true;
        if (e.kind === "rosso") pl.red = true;
      }
      return {
        side,
        formation: r.formation,
        starters: players.filter((p) => p.starter).sort((a, b) => (a.place ?? 99) - (b.place ?? 99)),
        bench: players.filter((p) => !p.starter),
      };
    })
    .filter((r) => r.starters.length);
}

/* ---------- momentum e tiri, dalla cronaca ---------- */

const WEIGHT: [RegExp, number, MatchShot["kind"] | null][] = [
  [/^goal!/i, 6, "gol"],
  [/^attempt saved/i, 3, "porta"],
  [/hits? the (bar|post|crossbar)/i, 2.5, "fuori"],
  [/^attempt missed/i, 2, "fuori"],
  [/^attempt blocked/i, 1.5, "murato"],
  [/^penalty .* (draws|wins)/i, 4, null],
  [/^corner,/i, 1.5, null],
  [/free kick in the attacking half/i, 0.6, null],
  [/^offside,/i, 0.4, null],
];

export function teamMatcher(d: any, base: Base) {
  const comps: any[] = d?.header?.competitions?.[0]?.competitors ?? [];
  const names: [Side, string][] = [];
  for (const c of comps) {
    const s = c.homeAway as Side;
    for (const v of [c.team?.displayName, c.team?.shortDisplayName, c.team?.name, c.team?.abbreviation]) if (v) names.push([s, norm(v)]);
  }
  names.push(["home", norm(base.home.name)], ["away", norm(base.away.name)]);
  return (label: string | undefined): Side | null => {
    const l = norm(label ?? "");
    if (!l) return null;
    return names.find(([, v]) => v === l)?.[0] ?? names.find(([, v]) => v.length > 3 && (l.includes(v) || v.includes(l)))?.[0] ?? null;
  };
}

export function momentumAndShots(d: any, base: Base, sideOf: (id?: string) => Side | null): { momentum: number[]; shots: MatchShot[] } {
  if (base.state === "pre") return { momentum: [], shots: [] };
  const byName = teamMatcher(d, base);
  const acts: { min: number; side: Side; w: number }[] = [];
  const shots: MatchShot[] = [];
  for (const c of (d?.commentary ?? []) as any[]) {
    const text: string = c.text ?? "";
    const hit = WEIGHT.find(([r]) => r.test(text));
    if (!hit) continue;
    const min = minuteOf(c.time?.displayValue) || Math.round(n(c.time?.value) / 60);
    // la squadra è tra parentesi «Nome (Squadra)», oppure subito dopo «Corner,» / «Offside,»
    const team = /\(([^)]+)\)/.exec(text)?.[1] ?? /^(?:corner|offside|penalty),?\s*([^.]+)\./i.exec(text)?.[1];
    const side = sideOf(c.play?.team?.id) ?? byName(c.play?.team?.displayName) ?? byName(team);
    if (!side) continue;
    acts.push({ min, side, w: hit[1] });
    if (hit[2]) shots.push({ minute: min, side, kind: hit[2], player: /^[^.]+\.\s*(?:[^.]+\.\s*)?([^(]+)\(/.exec(text)?.[1]?.trim() });
  }
  // posizione dei tiri, quando ESPN la fornisce nelle «plays»
  for (const p of (d?.plays ?? []) as any[]) {
    const t = `${p.type?.text ?? ""} ${p.type?.type ?? ""}`.toLowerCase();
    if (!/shot|goal|attempt/.test(t) || p.fieldPositionX === undefined) continue;
    const side = sideOf(p.team?.id);
    if (!side) continue;
    const sc = (v: unknown) => (n(v) > 1 ? n(v) / 100 : n(v));
    const min = minuteOf(p.clock?.displayValue);
    const kind: MatchShot["kind"] = p.scoringPlay || /goal/.test(t) ? "gol" : /saved|on target/.test(t) ? "porta" : /block/.test(t) ? "murato" : "fuori";
    const same = shots.find((s) => s.side === side && Math.abs(s.minute - min) <= 1 && s.x === undefined);
    const at = { x: sc(p.fieldPositionX), y: sc(p.fieldPositionY) };
    if (same) Object.assign(same, at);
    else shots.push({ minute: min, side, kind, player: p.participants?.[0]?.athlete?.displayName, ...at });
  }
  if (!acts.length) return { momentum: [], shots };
  const last = Math.max(90, ...acts.map((a) => a.min));
  const raw: number[] = [];
  for (let m = 0; m <= last; m++) {
    let v = 0;
    for (const a of acts) if (a.min <= m && m - a.min < 12) v += (a.side === "home" ? 1 : -1) * a.w * Math.exp(-(m - a.min) / 3.5);
    raw.push(v);
  }
  const max = Math.max(1, ...raw.map(Math.abs));
  const until = base.state === "in" ? Math.max(...acts.map((a) => a.min)) : last;
  return { momentum: raw.slice(0, until + 1).map((v) => Math.round((v / max) * 100) / 100), shots: shots.sort((a, b) => a.minute - b.minute) };
}

/* ---------- precedenti e forma ---------- */

function pastGame(e: any, teamId: string | undefined, names: Map<string, string>): PastGame | null {
  const date = e.gameDate ?? e.date;
  if (!date) return null;
  const hId = String(e.homeTeamId ?? e.homeTeam?.id ?? "");
  const aId = String(e.awayTeamId ?? e.awayTeam?.id ?? "");
  const home = e.homeTeam?.displayName ?? names.get(hId) ?? (e.atVs === "vs" ? names.get(String(teamId)) : e.opponent?.displayName) ?? "";
  const away = e.awayTeam?.displayName ?? names.get(aId) ?? (e.atVs === "vs" ? e.opponent?.displayName : names.get(String(teamId))) ?? "";
  const hsc = e.homeTeamScore ?? e.homeScore;
  const asc = e.awayTeamScore ?? e.awayScore;
  const score = hsc !== undefined && asc !== undefined ? `${hsc}-${asc}` : (e.score ?? "");
  const gr = String(e.gameResult ?? "").toUpperCase();
  const result = gr === "W" ? "V" : gr === "D" || gr === "T" ? "N" : gr === "L" ? "P" : undefined;
  if (!home || !away) return null;
  return { date, home, away, score, ...(e.leagueName || e.competition ? { competition: e.leagueName ?? e.competition } : {}), ...(result ? { result } : {}) };
}

export function history(d: any, base: Base): Pick<MatchDetail, "h2h" | "form"> {
  const names = new Map<string, string>([
    [base.home.id, base.home.name],
    [base.away.id, base.away.name],
  ]);
  const h2hMap = new Map<string, PastGame>();
  for (const g of (d?.headToHeadGames ?? []) as any[])
    for (const e of (g.events ?? []) as any[]) {
      const p = pastGame(e, g.team?.id, names);
      if (p) h2hMap.set(p.date.slice(0, 10), p);
    }
  const form: MatchDetail["form"] = [];
  const src: any[] = d?.boxscore?.form ?? d?.lastFiveGames ?? [];
  for (const g of src) {
    const side: Side | null = g.team?.id === base.home.id ? "home" : g.team?.id === base.away.id ? "away" : null;
    if (!side) continue;
    const games = ((g.events ?? []) as any[]).map((e) => pastGame(e, g.team?.id, names)).filter((x): x is PastGame => !!x);
    if (games.length) form.push({ side, games: games.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5) });
  }
  return { h2h: [...h2hMap.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10), form };
}

/** Tutto il resto della scheda, a partire dai dati di base già letti. */
export function matchExtras(d: any, base: Base, sport = "soccer") {
  const sideOf = (teamId?: string): Side | null => (teamId && teamId === base.home.id ? "home" : teamId && teamId === base.away.id ? "away" : null);
  const events = keyEvents(d, sideOf);
  const info = d?.gameInfo ?? {};
  const off: any[] = info.officials ?? [];
  const ref = off.find((o) => /referee/i.test(o.position?.displayName ?? o.position?.name ?? "")) ?? off[0];
  return {
    events,
    stats: teamStats(d, base, sport),
    lineups: sport === "soccer" ? lineups(d, base, events) : [],
    ...(sport === "soccer" ? momentumAndShots(d, base, sideOf) : { momentum: [], shots: [] }),
    ...history(d, base),
    ...(ref ? { referee: ref.displayName ?? ref.fullName } : {}),
    highlights: ((d?.videos ?? []) as any[])
      .map((v) => ({ title: v.headline ?? v.title ?? "Video", subtitle: v.description, url: v.links?.web?.href ?? v.links?.source?.href ?? "", thumb: v.thumbnail, video: v.links?.source?.mezzanine?.href ?? v.links?.source?.HD?.href ?? v.links?.source?.href }))
      .filter((v) => v.url || v.video),
    ...(n(info.attendance) > 0 ? { attendance: n(info.attendance) } : {}),
    ...(venueOf(d) ? { venueInfo: venueOf(d) } : {}),
    ...(teamColorsOf(d) ? { colors: teamColorsOf(d) } : {}),
    ...(sport !== "soccer" ? { us: usDetail(d, sport, sideOf) } : {}),
  };
}
