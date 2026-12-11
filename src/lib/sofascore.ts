import type { MatchDetail, MatchLineup, MatchPlayer, MatchShot } from "./sport";

/**
 * Dati avanzati da Sofascore (fonte NON ufficiale, senza API pubblica): voti, momentum, tiri con xG,
 * statistiche dettagliate e foto. Prima si prova dal browser, poi dal server dell'hub; se Sofascore
 * rifiuta si resta sui dati ESPN. Richieste normali, nessun tentativo di aggirare blocchi.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON esterno non documentato */

const API = "https://api.sofascore.com/api/v1/";
export const sofaPhoto = (id: number | string) => `https://api.sofascore.app/api/v1/player/${id}/image`;

async function sofaGet(path: string): Promise<any> {
  try {
    const r = await fetch(API + path, { headers: { Accept: "application/json" } });
    if (r.ok) return await r.json();
  } catch {
    /* il browser non può (CORS o rete): si passa dal server */
  }
  const r = await fetch(`/api/sport?op=sofa&path=${encodeURIComponent(path)}`);
  if (!r.ok) throw new Error("Sofascore non disponibile");
  return r.json();
}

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
/** Trova la partita su Sofascore per data e squadre. */
export async function findSofaEvent(m: Pick<MatchDetail, "id" | "date" | "home" | "away">): Promise<number | null> {
  if (memo.has(m.id)) return memo.get(m.id)!;
  const t = new Date(m.date).getTime();
  const days = [...new Set([new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }), new Date(t).toISOString().slice(0, 10)])];
  for (const d of days) {
    const data = await sofaGet(`sport/football/scheduled-events/${d}`);
    const ev = (data?.events ?? []).find(
      (e: any) => Math.abs(e.startTimestamp * 1000 - t) < 3 * 3600 * 1000 && sameTeam(e.homeTeam?.name ?? "", m.home.name) && sameTeam(e.awayTeam?.name ?? "", m.away.name),
    );
    if (ev) {
      memo.set(m.id, ev.id);
      return ev.id;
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
      id: `s${x.player?.id ?? i}`,
      name: x.player?.name ?? "?",
      short: x.player?.shortName?.split(" ").slice(-1)[0] ?? x.player?.name ?? "?",
      jersey: String(x.shirtNumber ?? x.jerseyNumber ?? ""),
      pos: POS[x.position ?? x.player?.position ?? ""] ?? x.position,
      place: x.substitute ? undefined : i + 1,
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

/** Le parti di scheda partita che Sofascore fa meglio. Lancia un errore se Sofascore non risponde o la partita non si trova. */
export async function sofaEnrich(m: MatchDetail): Promise<Partial<MatchDetail>> {
  const id = await findSofaEvent(m);
  if (!id) throw new Error("Partita non trovata su Sofascore");
  const [graph, lineups, shotmap, statistics] = await Promise.allSettled(["graph", "lineups", "shotmap", "statistics"].map((p) => sofaGet(`event/${id}/${p}`)));
  const out: Partial<MatchDetail> = { source: "sofascore" };

  if (graph.status === "fulfilled" && graph.value?.graphPoints?.length) {
    const pts: { minute: number; value: number }[] = graph.value.graphPoints;
    const last = Math.ceil(Math.max(...pts.map((p) => p.minute)));
    const arr = Array.from({ length: last + 1 }, () => 0);
    for (const p of pts) arr[Math.min(last, Math.round(p.minute))] = Math.max(-1, Math.min(1, p.value / 100));
    out.momentum = arr;
  }
  if (lineups.status === "fulfilled" && lineups.value?.home) {
    const ls = (["home", "away"] as const).map((sd) => mergeLineup(m.lineups.find((l) => l.side === sd), sd, lineups.value)).filter((l): l is MatchLineup => !!l);
    if (ls.length) out.lineups = ls;
  }
  if (shotmap.status === "fulfilled" && shotmap.value?.shotmap?.length) {
    const kind: Record<string, MatchShot["kind"]> = { goal: "gol", save: "porta", miss: "fuori", post: "fuori", block: "murato" };
    out.shots = (shotmap.value.shotmap as any[])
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
  if (statistics.status === "fulfilled") {
    const all = (statistics.value?.statistics ?? []).find((p: any) => p.period === "ALL");
    const stats: MatchDetail["stats"] = [];
    for (const g of all?.groups ?? [])
      for (const it of g.statisticsItems ?? []) {
        const label = STAT_IT[it.name] ?? it.name;
        if (stats.some((x) => x.label === label)) continue;
        stats.push({ group: GROUP_IT[g.groupName] ?? g.groupName, label, home: String(it.home), away: String(it.away), hv: Number(it.homeValue) || 0, av: Number(it.awayValue) || 0 });
      }
    if (stats.length) out.stats = stats;
  }
  return out;
}
