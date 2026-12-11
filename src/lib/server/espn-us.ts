import type { BoxGroup, BoxRow, UsDetail, UsDrive, UsPlay, UsShot, VenueRef } from "@/lib/sport";

/**
 * Dati in più per gli sport «a punti» (NBA, NFL, NHL, MLB…) dal summary di ESPN:
 * parziali, tabellino per giocatore, migliori, probabilità di vittoria, azioni,
 * drive (football americano), mappa dei tiri (basket), infortunati e quote.
 * Ogni campo è letto con prudenza: ESPN cambia spesso la forma dei dati.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON esterno, letto campo per campo */

type Side = "home" | "away";

const GROUP_IT: Record<string, string> = {
  passing: "Passaggi",
  rushing: "Corse",
  receiving: "Ricezioni",
  fumbles: "Fumble",
  defensive: "Difesa",
  interceptions: "Intercetti",
  kickReturns: "Ritorni di kickoff",
  puntReturns: "Ritorni di punt",
  kicking: "Calci piazzati",
  punting: "Punt",
  batting: "Battuta",
  pitching: "Lancio",
  forwards: "Attaccanti",
  defenses: "Difensori",
  goalies: "Portieri",
  skaters: "Giocatori",
};

const LABEL_IT: Record<string, string> = {
  FG: "TIRI",
  "3PT": "DA 3",
  FT: "LIBERI",
  OREB: "RO",
  DREB: "RD",
  REB: "RIMB",
  STL: "RUB",
  BLK: "STOP",
  TO: "PP",
  PF: "FALLI",
  PTS: "PUNTI",
  YDS: "YARD",
  AVG: "MEDIA",
  CAR: "CORSE",
  REC: "RIC",
  TGTS: "BERS",
  "C/ATT": "COMP/TENT",
  LONG: "MAX",
  SOLO: "SOLO",
  TOT: "TOT",
  NO: "N",
  PCT: "%",
  G: "GOL",
  A: "AST",
  SOG: "TIRI",
  HT: "HIT",
  BS: "TIRI MUR",
  TOI: "TEMPO",
  SV: "PARATE",
  SA: "TIRI SUBITI",
  GA: "GOL SUBITI",
  AB: "AB",
  R: "PUNTI",
  H: "VALIDE",
  RBI: "PBC",
  BB: "BB",
  K: "K",
};

const DESC_IT: Record<string, string> = {
  MIN: "Minuti giocati",
  TIRI: "Tiri dal campo segnati-tentati",
  "DA 3": "Tiri da tre segnati-tentati",
  LIBERI: "Tiri liberi segnati-tentati",
  RO: "Rimbalzi offensivi",
  RD: "Rimbalzi difensivi",
  RIMB: "Rimbalzi totali",
  AST: "Assist",
  RUB: "Palle rubate",
  STOP: "Stoppate",
  PP: "Palle perse",
  FALLI: "Falli personali",
  "+/-": "Differenza punti con il giocatore in campo",
  PUNTI: "Punti",
  YARD: "Yard",
  MEDIA: "Media",
  CORSE: "Portate di palla",
  RIC: "Ricezioni",
  BERS: "Volte in cui è stato cercato",
  "COMP/TENT": "Passaggi completati/tentati",
  MAX: "Guadagno più lungo",
  TD: "Touchdown",
  INT: "Intercetti",
  QBR: "Indice del quarterback (ESPN)",
  RTG: "Passer rating",
};

const LEADER_IT: Record<string, string> = {
  points: "Punti",
  rebounds: "Rimbalzi",
  assists: "Assist",
  passingYards: "Yard su passaggio",
  rushingYards: "Yard su corsa",
  receivingYards: "Yard in ricezione",
  sacks: "Sack",
  totalTackles: "Placcaggi",
  tackles: "Placcaggi",
  interceptions: "Intercetti",
  goals: "Gol",
  saves: "Parate",
  hits: "Valide",
  homeRuns: "Fuoricampo",
  RBIs: "Punti battuti a casa",
  rating: "Valutazione",
};

const PERIOD: Record<string, string> = { basketball: "Quarto", football: "Quarto", hockey: "Periodo", baseball: "Inning" };

const n = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : parseFloat(String(v ?? "")) || 0);

function athleteRow(a: any): BoxRow {
  const at = a?.athlete ?? {};
  const name: string = at.displayName ?? at.fullName ?? "?";
  return {
    id: at.id ? String(at.id) : name,
    name,
    short: at.shortName ?? name,
    ...(at.jersey ? { jersey: String(at.jersey) } : {}),
    ...(at.position?.abbreviation ? { pos: at.position.abbreviation } : {}),
    ...(at.headshot?.href ? { photo: at.headshot.href } : {}),
    ...(a?.starter ? { starter: true } : {}),
    ...(a?.didNotPlay ? { dnp: a.reason ? String(a.reason).replace(/^DNP-?\s*/i, "") || "Non ha giocato" : "Non ha giocato" } : {}),
    stats: ((a?.stats ?? []) as any[]).map((x) => String(x ?? "")),
  };
}

function boxOf(d: any, sideOf: (id?: string) => Side | null): UsDetail["box"] {
  const out: UsDetail["box"] = [];
  for (const t of (d?.boxscore?.players ?? []) as any[]) {
    const side = sideOf(t.team?.id);
    if (!side) continue;
    const groups: BoxGroup[] = [];
    for (const g of (t.statistics ?? []) as any[]) {
      const labels: string[] = ((g.labels ?? g.names ?? []) as any[]).map((l) => LABEL_IT[String(l)] ?? String(l));
      const rows = ((g.athletes ?? []) as any[]).map((a) => athleteRow(a));
      if (!rows.length || !labels.length) continue;
      const key = String(g.name ?? g.type ?? "box");
      groups.push({
        key,
        title: GROUP_IT[key] ?? (g.text || g.displayName || "Tabellino"),
        labels,
        descriptions: labels.map((l, i) => DESC_IT[l] ?? g.descriptions?.[i] ?? l),
        rows,
        ...(Array.isArray(g.totals) && g.totals.length ? { totals: (g.totals as any[]).map(String) } : {}),
      });
    }
    if (groups.length) out.push({ side, groups });
  }
  return out;
}

function periodsOf(d: any, sideOf: (id?: string) => Side | null, sport: string): UsDetail["periods"] {
  const comps: any[] = d?.header?.competitions?.[0]?.competitors ?? [];
  const get = (s: Side) => {
    const c = comps.find((x) => x.homeAway === s) ?? comps.find((x) => sideOf(x.team?.id ?? x.id) === s);
    return ((c?.linescores ?? []) as any[]).map((l) => String(l.displayValue ?? l.value ?? ""));
  };
  const home = get("home");
  const away = get("away");
  const len = Math.max(home.length, away.length);
  const regular = sport === "hockey" ? 3 : sport === "baseball" ? 9 : 4;
  const labels = Array.from({ length: len }, (_, i) => (i < regular ? String(i + 1) : sport === "hockey" && i === regular + 1 ? "RIG" : len - regular > 1 ? `S${i - regular + 1}` : "S"));
  return { labels, home, away };
}

function leadersOf(d: any, sideOf: (id?: string) => Side | null): UsDetail["leaders"] {
  const out: UsDetail["leaders"] = [];
  for (const t of (d?.leaders ?? []) as any[]) {
    const side = sideOf(t.team?.id);
    if (!side) continue;
    const items = ((t.leaders ?? []) as any[])
      .map((c) => {
        const top = c.leaders?.[0];
        if (!top?.athlete) return null;
        return {
          label: LEADER_IT[c.name] ?? c.displayName ?? c.name,
          value: String(top.displayValue ?? top.value ?? ""),
          name: top.athlete.displayName ?? top.athlete.shortName ?? "?",
          ...(top.athlete.id ? { id: String(top.athlete.id) } : {}),
          ...(top.athlete.headshot?.href ? { photo: top.athlete.headshot.href } : {}),
        };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    if (items.length) out.push({ side, items });
  }
  return out;
}

const KIND_IT: [RegExp, string][] = [
  [/touchdown/i, "Touchdown"],
  [/field goal good/i, "Field goal"],
  [/field goal/i, "Field goal"],
  [/safety/i, "Safety"],
  [/extra point|pat/i, "Trasformazione"],
  [/two.?point/i, "Trasformazione da 2"],
  [/interception/i, "Intercetto"],
  [/fumble/i, "Fumble"],
  [/punt/i, "Punt"],
  [/kickoff/i, "Kickoff"],
  [/sack/i, "Sack"],
  [/pass/i, "Passaggio"],
  [/rush|run/i, "Corsa"],
  [/penalty/i, "Penalità"],
  [/timeout/i, "Timeout"],
  [/end period|end of/i, "Fine periodo"],
  [/three point/i, "Tiro da 3"],
  [/free throw/i, "Tiro libero"],
  [/dunk/i, "Schiacciata"],
  [/layup/i, "Terzo tempo"],
  [/jump ?shot|jumper/i, "Tiro"],
  [/rebound/i, "Rimbalzo"],
  [/turnover/i, "Palla persa"],
  [/foul/i, "Fallo"],
  [/substitution/i, "Cambio"],
  [/goal/i, "Gol"],
  [/shot/i, "Tiro"],
];
const kindIt = (t: string) => KIND_IT.find(([r]) => r.test(t))?.[1];

/** Tutte le azioni in ordine, con il lato e il punteggio progressivo. Nel football stanno dentro i drive. */
function allPlays(d: any, sideOf: (id?: string) => Side | null): { raw: any; side: Side | null }[] {
  if (Array.isArray(d?.plays) && d.plays.length) return (d.plays as any[]).map((p) => ({ raw: p, side: sideOf(p.team?.id) }));
  const drives: any[] = [...((d?.drives?.previous ?? []) as any[]), ...(d?.drives?.current ? [d.drives.current] : [])];
  const seen = new Set<string>();
  const out: { raw: any; side: Side | null }[] = [];
  for (const dr of drives) {
    const side = sideOf(dr.team?.id);
    for (const p of (dr.plays ?? []) as any[]) {
      if (p.id && seen.has(String(p.id))) continue;
      if (p.id) seen.add(String(p.id));
      out.push({ raw: p, side: sideOf(p.start?.team?.id) ?? side });
    }
  }
  return out;
}

function playOf(p: any, side: Side | null): UsPlay {
  const type = String(p.type?.text ?? "");
  const text = String(p.text ?? type);
  return {
    period: n(p.period?.number) || 1,
    clock: String(p.clock?.displayValue ?? ""),
    text,
    side,
    home: n(p.homeScore),
    away: n(p.awayScore),
    scoring: !!p.scoringPlay,
    ...(p.scoreValue ? { points: n(p.scoreValue) } : {}),
    ...(kindIt(type || text) ? { kind: kindIt(type || text) } : {}),
  };
}

/** «NYJ 25» → yard dalla propria end zone (0-100) per la squadra che attacca. */
function yardOf(text: string | undefined, own: string | undefined): number | undefined {
  if (!text) return undefined;
  const m = /([A-Z]{2,4})?\s*(\d{1,2})$/.exec(text.trim());
  if (!m) return undefined;
  const v = Number(m[2]);
  if (v === 50 || !m[1]) return v;
  return own && m[1] === own ? v : 100 - v;
}

function drivesOf(d: any, sideOf: (id?: string) => Side | null): UsDrive[] | undefined {
  const list: any[] = [...((d?.drives?.previous ?? []) as any[]), ...(d?.drives?.current ? [d.drives.current] : [])];
  if (!list.length) return undefined;
  const RESULT: Record<string, string> = {
    TD: "Touchdown",
    Touchdown: "Touchdown",
    FG: "Field goal",
    "Field Goal": "Field goal",
    "Missed FG": "Field goal sbagliato",
    Punt: "Punt",
    INT: "Intercetto",
    Interception: "Intercetto",
    Fumble: "Fumble",
    "Downs": "Perso sui down",
    "Turnover on Downs": "Perso sui down",
    "End of Half": "Fine tempo",
    "End of Game": "Fine partita",
    Safety: "Safety",
  };
  return list.map((dr) => {
    const own: string | undefined = dr.team?.abbreviation;
    const result = String(dr.displayResult ?? dr.result ?? "");
    return {
      side: sideOf(dr.team?.id),
      period: n(dr.start?.period?.number) || 1,
      start: String(dr.start?.text ?? ""),
      startYard: yardOf(dr.start?.text, own),
      endYard: yardOf(dr.end?.text, own),
      result: RESULT[result] ?? result,
      yards: n(dr.yards),
      plays: n(dr.offensivePlays),
      time: String(dr.timeElapsed?.displayValue ?? ""),
      score: !!dr.isScore,
      desc: String(dr.description ?? ""),
    };
  });
}

function shotsOf(plays: { raw: any; side: Side | null }[]): UsShot[] | undefined {
  const out: UsShot[] = [];
  for (const { raw: p, side } of plays) {
    if (!p.shootingPlay || !side) continue;
    const c = p.coordinate;
    if (!c) continue;
    const x = n(c.x);
    let y = n(c.y);
    if (x < 0 || x > 50 || y < 0 || y > 94) continue;
    if (/free throw/i.test(p.type?.text ?? p.text ?? "")) continue;
    if (y > 47) y = 94 - y; // sempre la metà campo attaccata
    out.push({
      x,
      y,
      made: !!p.scoringPlay,
      side,
      three: n(p.scoreValue) === 3 || /three point|3-pt/i.test(String(p.text ?? "")),
      player: p.participants?.[0]?.athlete?.displayName,
      text: String(p.text ?? ""),
      period: n(p.period?.number) || 1,
    });
  }
  return out.length ? out : undefined;
}

export function venueOf(d: any): VenueRef | undefined {
  const v = d?.gameInfo?.venue;
  if (!v?.fullName) return undefined;
  return {
    name: v.fullName,
    ...(v.address?.city ? { city: [v.address.city, v.address.state].filter(Boolean).join(", ") } : {}),
    ...(n(v.capacity) > 0 ? { capacity: n(v.capacity) } : {}),
    ...(v.images?.[0]?.href ? { photo: v.images[0].href } : {}),
    ...(typeof v.indoor === "boolean" ? { indoor: v.indoor } : {}),
    ...(typeof v.grass === "boolean" ? { grass: v.grass } : {}),
  };
}

/** Colori delle squadre come li dà ESPN (esadecimale senza #). */
export function teamColorsOf(d: any): { home: string; away: string } | undefined {
  const comps: any[] = d?.header?.competitions?.[0]?.competitors ?? [];
  const col = (s: Side) => comps.find((c) => c.homeAway === s)?.team?.color;
  const h = col("home"),
    a = col("away");
  return /^[0-9a-f]{6}$/i.test(h ?? "") && /^[0-9a-f]{6}$/i.test(a ?? "") ? { home: `#${h}`, away: `#${a}` } : undefined;
}

export function usDetail(d: any, sport: string, sideOf: (id?: string) => Side | null): UsDetail | undefined {
  const plays = allPlays(d, sideOf);
  const box = boxOf(d, sideOf);
  const periods = periodsOf(d, sideOf, sport);
  if (!box.length && !plays.length && !periods.home.length) return undefined;

  const byId = new Map(plays.map((p) => [String(p.raw.id ?? ""), p]));
  const winProb = ((d?.winprobability ?? []) as any[])
    .map((w) => ({ p: n(w.homeWinPercentage), period: n(byId.get(String(w.playId ?? ""))?.raw.period?.number) || 0 }))
    .filter((w) => w.p >= 0 && w.p <= 1);
  // i periodi mancanti si riempiono col precedente
  for (let i = 0; i < winProb.length; i++) if (!winProb[i].period) winProb[i].period = winProb[i - 1]?.period || 1;

  const injuries: NonNullable<UsDetail["injuries"]> = [];
  for (const t of (d?.injuries ?? []) as any[]) {
    const side = sideOf(t.team?.id);
    if (!side) continue;
    for (const i of (t.injuries ?? []) as any[]) {
      if (!i.athlete?.displayName) continue;
      const status = String(i.status ?? i.type?.description ?? "");
      injuries.push({ side, name: i.athlete.displayName, status: /^out$/i.test(status) ? "Fuori" : /questionable/i.test(status) ? "In dubbio" : /day-to-day/i.test(status) ? "Giorno per giorno" : /doubtful/i.test(status) ? "Improbabile" : status, ...(i.details?.type ? { detail: [i.details.type, i.details.detail].filter(Boolean).join(", ") } : {}) });
    }
  }
  const pc = (d?.pickcenter ?? [])[0];
  const odds = pc?.details ? `Favorita: ${pc.details}${pc.overUnder ? ` · totale ${pc.overUnder}` : ""}` : undefined;
  const series = d?.seasonseries?.[0]?.summary;

  return {
    periods,
    box,
    leaders: leadersOf(d, sideOf),
    winProb,
    plays: plays.map((p) => playOf(p.raw, p.side)).slice(-700),
    ...(sport === "football" ? { drives: drivesOf(d, sideOf) } : {}),
    ...(sport === "basketball" ? { shots: shotsOf(plays) } : {}),
    ...(injuries.length ? { injuries } : {}),
    ...(odds ? { odds } : {}),
    ...(series ? { series: String(series) } : {}),
    periodName: PERIOD[sport] ?? "Periodo",
  };
}
