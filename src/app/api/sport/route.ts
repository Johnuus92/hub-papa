import { competitionsFor, leagueOf, type F1Standings, type LiveMatch, type MatchDetail, type StandingRow, type StandingTable } from "@/lib/sport";
import { matchExtras } from "@/lib/server/espn-match";
import { fail } from "@/lib/server/respond";
import type { SportFixture } from "@/lib/types";

/**
 * Dati sportivi gratuiti, senza chiave:
 *  - ESPN (site.api.espn.com): squadre, calendario e risultati di calcio, NBA, NFL
 *  - Jolpica (api.jolpi.ca, erede di Ergast): calendario della Formula 1
 * Solo percorsi ammessi; risposte in cache per un'ora.
 */
const ESPN = "https://site.api.espn.com/apis/site/v2/sports";
const UA = "HubPersonale/1.0 (uso personale)";

async function get<T>(url: string, revalidate = 3600): Promise<T | null> {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(12000), next: { revalidate } });
  if (!r.ok) return null;
  return (await r.json()) as T;
}

interface EspnTeam {
  team: { id: string; displayName: string; shortDisplayName?: string; logos?: { href: string }[] };
}
interface EspnEvent {
  id: string;
  date: string;
  name?: string;
  competitions?: {
    venue?: { fullName?: string; address?: { city?: string } };
    competitors?: { homeAway: string; team: { displayName: string; shortDisplayName?: string }; score?: string | { displayValue?: string } }[];
    status?: { type?: { completed?: boolean; state?: string } };
  }[];
}

const okSlug = (s: string) => /^[a-z0-9._]{2,30}$/.test(s);
const SPORTS = new Set(["soccer", "basketball", "football", "hockey", "baseball"]);

function toFixture(e: EspnEvent, team: string, league: string): SportFixture | null {
  const c = e.competitions?.[0];
  const home = c?.competitors?.find((x) => x.homeAway === "home");
  const away = c?.competitors?.find((x) => x.homeAway === "away");
  if (!e.id || !e.date || !home || !away) return null;
  const sc = (x: typeof home) => (typeof x.score === "string" ? x.score : x.score?.displayValue ?? "");
  const completed = !!c?.status?.type?.completed;
  return {
    id: `${league}:${e.id}`,
    team,
    league,
    competition: leagueOf(league)?.name ?? league,
    date: e.date,
    title: `${home.team.shortDisplayName || home.team.displayName} – ${away.team.shortDisplayName || away.team.displayName}`,
    home: home.team.displayName,
    away: away.team.displayName,
    venue: [c?.venue?.fullName, c?.venue?.address?.city].filter(Boolean).join(", ") || undefined,
    completed,
    ...(completed && sc(home) !== "" ? { score: `${sc(home)}-${sc(away)}` } : {}),
  };
}

/* ---------- risultati, classifiche, dettaglio partita ---------- */

interface EspnStatus {
  displayClock?: string;
  type?: { state?: string; completed?: boolean; name?: string; shortDetail?: string };
}
interface EspnCompetitor {
  id?: string;
  homeAway: string;
  winner?: boolean;
  score?: string | { displayValue?: string };
  team: { id?: string; displayName: string; shortDisplayName?: string; logo?: string; logos?: { href: string }[] };
}

function statusIt(st: EspnStatus | undefined, date: string): { state: LiveMatch["state"]; status: string } {
  const name = st?.type?.name ?? "";
  const state = (st?.type?.state as LiveMatch["state"]) || "pre";
  if (/POSTPONED/.test(name)) return { state: "post", status: "Rinviata" };
  if (/CANCELED|CANCELLED/.test(name)) return { state: "post", status: "Annullata" };
  if (/SUSPENDED|ABANDONED/.test(name)) return { state: "post", status: "Sospesa" };
  if (/HALFTIME/.test(name)) return { state: "in", status: "Intervallo" };
  if (/SHOOTOUT/.test(name) && state === "in") return { state, status: "Rigori" };
  if (state === "post") {
    const d = st?.type?.shortDetail ?? "";
    return { state, status: /AET/.test(d) ? "Finale d.t.s." : /Pen|PK/i.test(d) ? "Finale d.c.r." : "Finale" };
  }
  if (state === "in") return { state, status: st?.displayClock && /'/.test(st.displayClock) ? st.displayClock : st?.type?.shortDetail || "In corso" };
  const t = new Date(date).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  return { state: "pre", status: t };
}

function side(c: EspnCompetitor | undefined, showScore: boolean) {
  const sc = typeof c?.score === "string" ? c.score : c?.score?.displayValue;
  return {
    id: c?.team.id ?? c?.id ?? "",
    name: c?.team.displayName ?? "?",
    logo: c?.team.logo ?? c?.team.logos?.[0]?.href,
    ...(showScore && sc !== undefined && sc !== "" ? { score: sc } : {}),
    ...(c?.winner ? { winner: true } : {}),
  };
}

function toLive(id: string, date: string, league: string, st: EspnStatus | undefined, comps: EspnCompetitor[] | undefined): LiveMatch | null {
  const h = comps?.find((x) => x.homeAway === "home");
  const a = comps?.find((x) => x.homeAway === "away");
  if (!id || !date || !h || !a) return null;
  const s = statusIt(st, date);
  const show = s.state !== "pre" && s.status !== "Rinviata" && s.status !== "Annullata";
  return { id, league, date, ...s, home: side(h, show), away: side(a, show) };
}

const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : Number(v) || 0);

interface EspnStandingEntry {
  team: { id: string; displayName: string; logos?: { href: string }[] };
  note?: { color?: string; description?: string };
  stats?: { name: string; type?: string; value?: number; displayValue?: string }[];
}
interface EspnStandingNode {
  name?: string;
  isConference?: boolean;
  children?: EspnStandingNode[];
  standings?: { entries?: EspnStandingEntry[] };
}

const ZONE_IT: [RegExp, string][] = [
  [/champions league/i, "Champions League"],
  [/europa league/i, "Europa League"],
  [/conference/i, "Conference League"],
  [/relegation play/i, "Spareggio retrocessione"],
  [/relegation/i, "Retrocessione"],
  [/promotion play/i, "Play-off promozione"],
  [/promotion/i, "Promozione"],
  [/round of 16|last 16/i, "Ottavi di finale"],
  [/knockout|play-?off/i, "Spareggi"],
  [/eliminated/i, "Eliminata"],
  [/clinched/i, "Qualificata"],
];
const zoneIt = (d: string) => ZONE_IT.find(([r]) => r.test(d))?.[1] ?? d;

/** Zone playoff dalle teste di serie (ESPN non le colora per gli sport americani). */
const SEED_ZONES: Record<string, [number, number, string, string][]> = {
  nfl: [
    [1, 1, "N° 1: turno di riposo e fattore campo", "#16a34a"],
    [2, 4, "Vincente di division: playoff", "#2563eb"],
    [5, 7, "Wild card: playoff", "#7c3aed"],
  ],
  nba: [
    [1, 6, "Playoff", "#2563eb"],
    [7, 10, "Play-in", "#ea580c"],
  ],
  wnba: [[1, 8, "Playoff", "#2563eb"]],
  nhl: [[1, 8, "Playoff", "#2563eb"]],
};
// colonne in più per gli sport americani, nell'ordine in cui si mostrano
const EXTRA: { key: string; match: (n: string, t: string) => boolean; label: string; title: string }[] = [
  { key: "home", match: (n, t) => t === "home" || n === "home", label: "Casa", title: "Record in casa" },
  { key: "road", match: (n, t) => t === "road" || t === "away" || n === "road", label: "Trasf.", title: "Record in trasferta" },
  { key: "div", match: (n, t) => t === "vsdiv" || n === "vs. div.", label: "Div.", title: "Record contro la propria division" },
  { key: "conf", match: (n, t) => t === "vsconf" || n === "vs. conf.", label: "Conf.", title: "Record contro la propria conference" },
  { key: "pf", match: (n) => n === "pointsfor", label: "PF", title: "Punti fatti" },
  { key: "pa", match: (n) => n === "pointsagainst", label: "PS", title: "Punti subiti" },
  { key: "diff", match: (n) => n === "pointdifferential" || n === "differential", label: "Diff.", title: "Differenza punti" },
  { key: "gb", match: (n) => n === "gamesbehind", label: "Dist.", title: "Partite di distacco" },
  { key: "streak", match: (n) => n === "streak", label: "Serie", title: "Serie in corso (V = vittorie, P = sconfitte)" },
];

function tables(node: EspnStandingNode, out: StandingTable[], fallback: string, league = "", level = 0) {
  const entries = node.standings?.entries;
  if (entries?.length) {
    const american = !!SEED_ZONES[league] || ["college-football", "mens-college-basketball", "mlb"].includes(league);
    let rows: StandingRow[] = entries.map((e, i) => {
      const st = Object.fromEntries((e.stats ?? []).map((x) => [x.name, x]));
      const v = (k: string) => num(st[k]?.value);
      const gf = v("pointsFor");
      const ga = v("pointsAgainst");
      const seed = v("playoffSeed") || undefined;
      const clinch = st.clincher?.displayValue?.trim() || undefined;
      const extra = american
        ? EXTRA.flatMap((x) => {
            const it = (e.stats ?? []).find((s) => x.match(s.name.toLowerCase(), (s.type ?? "").toLowerCase()));
            let val = it?.displayValue ?? "";
            if (!val) return [];
            if (x.key === "streak") val = val.replace(/^W/, "V").replace(/^L/, "P");
            if (x.key === "gb" && (val === "0" || val === "-")) val = "–";
            return [{ key: x.key, label: x.label, title: x.title, value: val }];
          })
        : undefined;
      return {
        rank: v("rank") || i + 1,
        team: { id: e.team.id, name: e.team.displayName, logo: e.team.logos?.[0]?.href },
        played: v("gamesPlayed") || v("wins") + v("losses") + v("ties"),
        win: v("wins"),
        draw: v("ties"),
        loss: v("losses"),
        gf,
        ga,
        diff: st.pointDifferential ? v("pointDifferential") : gf - ga,
        points: v("points"),
        ...(st.winPercent ? { pct: st.winPercent.displayValue ?? String(v("winPercent")), _wp: v("winPercent") } : {}),
        ...(seed ? { seed } : {}),
        ...(clinch ? { clinch } : {}),
        ...(extra?.length ? { extra } : {}),
        ...(e.note?.color && e.note.description ? { zone: { color: e.note.color.startsWith("#") ? e.note.color : `#${e.note.color}`, label: zoneIt(e.note.description) } } : {}),
      } as StandingRow & { _wp?: number };
    });
    const hasRank = entries.some((e) => (e.stats ?? []).some((x) => x.name === "rank" && num(x.value) > 0));
    const conference = !!node.isConference || level === 1;
    if (american && conference && rows.every((r) => r.seed)) {
      // classifica di conference: in ordine di testa di serie, con le zone playoff
      rows.sort((a, b) => a.seed! - b.seed!);
      const zones = SEED_ZONES[league] ?? [];
      rows = rows.map((r) => {
        const z = zones.find(([lo, hi]) => r.seed! >= lo && r.seed! <= hi);
        return { ...r, rank: r.seed!, ...(z ? { zone: { label: z[2], color: z[3] } } : r.clinch === "e" ? { zone: { label: "Eliminata", color: "#dc2626" } } : {}) };
      });
    } else if (!hasRank) {
      // ESPN non dà la posizione: si ordina per percentuale di vittorie, poi vittorie e differenza
      const wp = (r: StandingRow & { _wp?: number }) => r._wp ?? (r.played ? (r.win + r.draw / 2) / r.played : 0);
      rows.sort((a, b) => (american ? wp(b) - wp(a) || b.win - a.win || b.diff - a.diff : b.points - a.points || b.diff - a.diff || b.gf - a.gf));
      rows = rows.map((r, i) => ({ ...r, rank: i + 1 }));
    } else rows.sort((a, b) => a.rank - b.rank);
    rows = rows.map(({ _wp, ...r }: StandingRow & { _wp?: number }) => (void _wp, r));
    out.push({ name: node.name ?? fallback, rows, ...(american && (conference || level === 2) ? { kind: conference ? "conference" : "division" } : {}) });
  }
  for (const c of node.children ?? []) tables(c, out, fallback, league, level + 1);
}

const GP_IT: Record<string, string> = {
  Australia: "GP d'Australia", China: "GP di Cina", Japan: "GP del Giappone", Bahrain: "GP del Bahrein", "Saudi Arabia": "GP dell'Arabia Saudita", USA: "GP degli Stati Uniti", "United States": "GP degli Stati Uniti",
  Italy: "GP d'Italia", Monaco: "GP di Monaco", Spain: "GP di Spagna", Canada: "GP del Canada", Austria: "GP d'Austria", UK: "GP di Gran Bretagna", "United Kingdom": "GP di Gran Bretagna", Belgium: "GP del Belgio",
  Hungary: "GP d'Ungheria", Netherlands: "GP d'Olanda", Azerbaijan: "GP dell'Azerbaigian", Singapore: "GP di Singapore", Mexico: "GP del Messico", Brazil: "GP del Brasile", Qatar: "GP del Qatar", UAE: "GP di Abu Dhabi", "United Arab Emirates": "GP di Abu Dhabi",
};

export async function GET(req: Request) {
  try {
    const sp = new URL(req.url).searchParams;
    const op = sp.get("op");

    if (op === "teams") {
      const league = sp.get("league") ?? "";
      const l = leagueOf(league);
      if (!l?.pick) throw new Error("Campionato non disponibile");
      const d = await get<{ sports?: { leagues?: { teams?: EspnTeam[] }[] }[] }>(`${ESPN}/${l.sport}/${league}/teams?limit=500`);
      const teams = (d?.sports?.[0]?.leagues?.[0]?.teams ?? []).map((t) => ({ id: t.team.id, name: t.team.displayName, logo: t.team.logos?.[0]?.href }));
      if (!teams.length) throw new Error("Elenco squadre non disponibile, riprova più tardi");
      return Response.json(teams.sort((a, b) => a.name.localeCompare(b.name, "it")), { headers: { "Cache-Control": "public, s-maxage=86400" } });
    }

    if (op === "schedule") {
      const sport = sp.get("sport") ?? "";
      const league = sp.get("league") ?? "";
      const id = sp.get("team") ?? "";
      if (!SPORTS.has(sport) || !okSlug(league) || !/^\d{1,8}$/.test(id)) throw new Error("Squadra non valida");
      const key = `${sport}/${league}/${id}`;
      const out = new Map<string, SportFixture>();
      await Promise.all(
        competitionsFor(sport, league).flatMap((comp) =>
          // calcio: «fixture=true» dà le prossime partite, senza dà quelle giocate; basket e NFL hanno tutto insieme
          (sport === "soccer" ? ["?fixture=true", ""] : [""]).map(async (q) => {
            const d = await get<{ events?: EspnEvent[] }>(`${ESPN}/${sport}/${comp}/teams/${id}/schedule${q}`);
            for (const e of d?.events ?? []) {
              const f = toFixture(e, key, comp);
              if (f && (!out.has(f.id) || f.completed)) out.set(f.id, f);
            }
          }),
        ),
      );
      const now = Date.now();
      const list = [...out.values()].filter((f) => Math.abs(new Date(f.date).getTime() - now) < 120 * 86400000);
      return Response.json(list.sort((a, b) => a.date.localeCompare(b.date)), { headers: { "Cache-Control": "public, s-maxage=1800" } });
    }

    if (op === "f1") {
      const d = await get<{ MRData?: { RaceTable?: { Races?: { round: string; raceName: string; date: string; time?: string; Circuit?: { circuitName?: string; Location?: { locality?: string; country?: string } }; Qualifying?: { date: string; time?: string }; Sprint?: { date: string; time?: string } }[] } } }>(
        "https://api.jolpi.ca/ergast/f1/current.json",
      );
      const races = d?.MRData?.RaceTable?.Races ?? [];
      const out: SportFixture[] = [];
      const now = Date.now();
      for (const r of races) {
        const country = r.Circuit?.Location?.country ?? "";
        // due GP nello stesso paese (es. Spagna, Stati Uniti): si aggiunge la città
        const twice = races.filter((x) => x.Circuit?.Location?.country === country).length > 1;
        const name = GP_IT[country] ? `${GP_IT[country]}${twice ? ` (${r.Circuit?.Location?.locality})` : ""}` : r.raceName;
        const venue = [...new Set([r.Circuit?.circuitName, r.Circuit?.Location?.locality].filter(Boolean))].join(", ");
        const at = (dd: string, t?: string) => `${dd}T${t ?? "12:00:00Z"}`;
        const add = (id: string, title: string, iso: string) => out.push({ id, team: "f1", league: "f1", competition: "Formula 1", date: iso, title, venue, completed: new Date(iso).getTime() < now - 3 * 3600 * 1000 });
        if (r.Qualifying) add(`f1:${r.round}:q`, `Qualifiche ${name}`, at(r.Qualifying.date, r.Qualifying.time));
        if (r.Sprint) add(`f1:${r.round}:s`, `Sprint ${name}`, at(r.Sprint.date, r.Sprint.time));
        add(`f1:${r.round}`, name, at(r.date, r.time));
      }
      if (!out.length) throw new Error("Calendario F1 non disponibile");
      return Response.json(out.filter((f) => Math.abs(new Date(f.date).getTime() - now) < 120 * 86400000), { headers: { "Cache-Control": "public, s-maxage=3600" } });
    }

    if (op === "scoreboard") {
      const league = sp.get("league") ?? "";
      const date = sp.get("date") ?? "";
      const l = leagueOf(league);
      if (!l || !/^(\d{8}(-\d{8})?|\d{4})$/.test(date)) throw new Error("Richiesta non valida");
      // ESPN divide le partite per giorno americano: quelle della notte italiana (es. NBA alle 04:00 del 22)
      // stanno nel tabellone del giorno prima. Per un giorno solo si chiedono anche quello precedente
      // e si tengono le partite che, in ora italiana, cadono proprio nel giorno scelto.
      const day = date.length === 8;
      const prev = day ? ymdShift(date, -1) : "";
      type Board = { leagues?: { logos?: { href?: string; rel?: string[] }[] }[]; events?: (EspnEvent & { status?: EspnStatus; competitions?: { status?: EspnStatus; competitors?: EspnCompetitor[] }[] })[] };
      // il tabellone di un giorno si rilegge sempre fresco (con una memoria i risultati restavano indietro);
      // i due giorni si chiedono separati (l'intervallo «dates=A-B» di ESPN per l'NBA torna vuoto)
      const boards = day
        ? await Promise.all([prev, date].map((x) => get<Board>(`${ESPN}/${l.sport}/${league}/scoreboard?dates=${x}`, 0)))
        : [await get<Board>(`${ESPN}/${l.sport}/${league}/scoreboard?dates=${date}&limit=1000`, 600)];
      const d = boards.find((b) => b?.leagues?.length) ?? boards[0];
      const seen = new Set<string>();
      const events = boards.flatMap((b) => b?.events ?? []).filter((e) => !seen.has(e.id) && !!seen.add(e.id));
      const want = day ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}` : "";
      const list = events
        .filter((e) => !day || romeDay(e.date) === want)
        .map((e) => toLive(e.id, e.date, league, e.competitions?.[0]?.status ?? e.status, e.competitions?.[0]?.competitors))
        .filter((x): x is LiveMatch => !!x)
        .sort((a, b) => a.date.localeCompare(b.date));
      // logo della lega: quello per sfondo chiaro se c'è, altrimenti il primo
      const logos = d?.leagues?.[0]?.logos ?? [];
      const leagueLogo = (logos.find((x) => x.rel?.includes("default")) ?? logos[0])?.href;
      if (leagueLogo) for (const m of list) m.leagueLogo = leagueLogo;
      const live = list.some((m) => m.state === "in");
      return Response.json(list, { headers: { "Cache-Control": `public, s-maxage=${live ? 8 : 60}` } });
    }

    if (op === "standings") {
      const league = sp.get("league") ?? "";
      const l = leagueOf(league);
      if (!l) throw new Error("Campionato non disponibile");
      const url = `https://site.api.espn.com/apis/v2/sports/${l.sport}/${league}/standings`;
      const out: StandingTable[] = [];
      if (SEED_ZONES[league]) {
        // NFL, NBA…: classifica per conference (playoff) e per division
        const [conf, div] = await Promise.all([get<EspnStandingNode>(url, 900), get<EspnStandingNode>(`${url}?level=3`, 900)]);
        if (conf) tables(conf, out, l.name, league);
        if (div) {
          const divs: StandingTable[] = [];
          tables(div, divs, l.name, league);
          out.push(...divs.filter((t) => t.kind === "division"));
        }
      } else {
        const d = await get<EspnStandingNode>(url, 900);
        if (d) tables(d, out, l.name, league);
      }
      if (!out.length) throw new Error("Classifica non disponibile per questa competizione");
      return Response.json(out, { headers: { "Cache-Control": "public, s-maxage=900" } });
    }

    if (op === "playoffs") {
      // tabellone reale dei playoff (NFL, NBA…): partite della post-season raggruppate per turno e per sfida
      const league = sp.get("league") ?? "";
      const l = leagueOf(league);
      if (!l || !SEED_ZONES[league]) throw new Error("Playoff non disponibili per questa competizione");
      const now = new Date();
      const y = now.getFullYear(), mo = now.getMonth();
      // anno della stagione per ESPN: NFL = anno d'inizio; NBA/NHL = anno di fine; WNBA = anno solare
      const season = league === "nfl" ? (mo >= 2 ? y : y - 1) : league === "wnba" ? y : mo >= 6 ? y + 1 : y;
      type PEv = EspnEvent & { status?: EspnStatus; week?: { number?: number }; competitions?: { status?: EspnStatus; competitors?: EspnCompetitor[]; notes?: { headline?: string }[] }[] };
      const d = await get<{ events?: PEv[] }>(`${ESPN}/${l.sport}/${league}/scoreboard?seasontype=3&dates=${season}&limit=300`, 600);
      const NFL_WEEK = ["", "Wild card", "Divisional round", "Finali di conference", "Pro Bowl", "Super Bowl"];
      const roundIt = (h: string) =>
        h
          .replace(/\s*-\s*Game\s*\d+.*$/i, "")
          .replace(/^East(ern)?\b/i, "Est:")
          .replace(/^West(ern)?\b/i, "Ovest:")
          .replace(/(AFC|NFC)\s+/, "$1: ")
          .replace(/First Round|Wild ?Card( Playoffs?)?/i, "Primo turno")
          .replace(/Divisional( Playoffs?| Round)?/i, "Divisional round")
          .replace(/Conference Semifinals|Semifinals/i, "Semifinali")
          .replace(/Conference Finals|Championship|Finals?$/i, "Finale")
          .replace(/Play-?In( Tournament)?/i, "Play-in")
          .trim();
      const rounds = new Map<string, Map<string, { a: LiveMatch["home"]; b: LiveMatch["away"]; games: LiveMatch[] }>>();
      for (const e of d?.events ?? []) {
        const c = e.competitions?.[0];
        const m = toLive(e.id, e.date, league, c?.status ?? e.status, c?.competitors);
        if (!m) continue;
        const head = c?.notes?.[0]?.headline || (league === "nfl" ? NFL_WEEK[e.week?.number ?? 0] : "") || "Playoff";
        if (/pro bowl/i.test(head)) continue;
        const r = roundIt(head);
        const key = [m.home.name, m.away.name].sort().join("|");
        if (!rounds.has(r)) rounds.set(r, new Map());
        const ser = rounds.get(r)!;
        if (!ser.has(key)) ser.set(key, { a: m.home, b: m.away, games: [] });
        ser.get(key)!.games.push(m);
      }
      const out = [...rounds.entries()].map(([name, ser]) => ({
        name,
        series: [...ser.values()].map((x) => {
          const won = (t: LiveMatch["home"], o: LiveMatch["home"]) => t.winner || (!o.winner && Number(t.score ?? 0) > Number(o.score ?? 0));
          const wins = (n: string) => x.games.filter((g) => g.state === "post" && ((g.home.name === n && won(g.home, g.away)) || (g.away.name === n && won(g.away, g.home)))).length;
          return { a: { name: x.a.name, logo: x.a.logo, id: x.a.id }, b: { name: x.b.name, logo: x.b.logo, id: x.b.id }, winsA: wins(x.a.name), winsB: wins(x.b.name), games: x.games.sort((p, q) => p.date.localeCompare(q.date)) };
        }),
        first: Math.min(...[...ser.values()].flatMap((x) => x.games.map((g) => Date.parse(g.date)))),
      }));
      out.sort((a, b) => a.first - b.first);
      return Response.json({ season, rounds: out.map(({ first, ...r }) => (void first, r)) }, { headers: { "Cache-Control": "public, s-maxage=600" } });
    }

    if (op === "summary") {
      const league = sp.get("league") ?? "";
      const id = sp.get("id") ?? "";
      const l = leagueOf(league);
      if (!l || !/^\d{1,12}$/.test(id)) throw new Error("Partita non valida");
      const d = await get<{ header?: { competitions?: { date: string; status?: EspnStatus; competitors?: EspnCompetitor[] }[] }; gameInfo?: { venue?: { fullName?: string; address?: { city?: string } } } }>(`${ESPN}/${l.sport}/${league}/summary?event=${id}`, 0);
      const c = d?.header?.competitions?.[0];
      const base = c ? toLive(id, c.date, league, c.status, c.competitors) : null;
      if (!base) throw new Error("Partita non trovata");
      const v = d?.gameInfo?.venue;
      const detail: MatchDetail = {
        ...base,
        competition: l.name,
        venue: [v?.fullName, v?.address?.city].filter(Boolean).join(", ") || undefined,
        ...matchExtras(d, base, l.sport),
      };
      return Response.json(detail, { headers: { "Cache-Control": `public, s-maxage=${base.state === "in" ? 8 : 120}` } });
    }

    if (op === "photos") {
      // foto dei calciatori da Wikidata (libere, da Wikimedia Commons): ESPN ne ha pochissime
      const names = [...new Set((sp.get("names") ?? "").split("|").map((x) => x.trim()).filter((x) => x.length > 2 && x.length < 60 && !/["\\]/.test(x)))].slice(0, 60);
      if (!names.length) return Response.json({});
      const values = names.flatMap((x) => [`"${x}"@en`, `"${x}"@it`, `"${x}"@es`]).join(" ");
      const q = `SELECT ?name ?img ?sl WHERE { VALUES ?name { ${values} } ?p rdfs:label ?name; wdt:P106 wd:Q937857; wdt:P18 ?img; wikibase:sitelinks ?sl. }`;
      const r = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, {
        headers: { "User-Agent": UA, Accept: "application/sparql-results+json" },
        signal: AbortSignal.timeout(15000),
        next: { revalidate: 604800 },
      });
      if (!r.ok) throw new Error("Foto non disponibili");
      const d = (await r.json()) as { results?: { bindings?: { name: { value: string }; img: { value: string }; sl: { value: string } }[] } };
      const best = new Map<string, { img: string; sl: number }>();
      for (const b of d.results?.bindings ?? []) {
        const sl = Number(b.sl.value) || 0;
        if ((best.get(b.name.value)?.sl ?? -1) < sl) best.set(b.name.value, { img: b.img.value, sl });
      }
      const out: Record<string, string> = {};
      for (const [k, v] of best) out[k] = `${v.img.replace(/^http:/, "https:")}?width=160`;
      return Response.json(out, { headers: { "Cache-Control": "public, s-maxage=604800" } });
    }

    if (op === "roster") {
      const league = sp.get("league") ?? "";
      const id = sp.get("team") ?? "";
      const l = leagueOf(league);
      if (!l || !/^\d{1,8}$/.test(id)) throw new Error("Squadra non valida");
      const [info, roster] = await Promise.all([
        get<{ team?: { displayName?: string; logos?: { href: string }[]; location?: string; franchise?: { venue?: { fullName?: string } } } }>(`${ESPN}/${l.sport}/${league}/teams/${id}`, 86400),
        get<{ athletes?: ({ id: string; displayName: string; jersey?: string; position?: { abbreviation?: string }; age?: number; citizenship?: string; headshot?: { href?: string } } | { items?: { id: string; displayName: string; jersey?: string; position?: { abbreviation?: string }; age?: number; citizenship?: string; headshot?: { href?: string } }[] })[]; coach?: { firstName?: string; lastName?: string }[] }>(`${ESPN}/${l.sport}/${league}/teams/${id}/roster`, 86400),
      ]);
      // il basket/NFL raggruppa gli atleti per reparto
      const flat = (roster?.athletes ?? []).flatMap((a) => ("items" in a && a.items ? a.items : [a])) as { id: string; displayName: string; jersey?: string; position?: { abbreviation?: string }; age?: number; citizenship?: string; headshot?: { href?: string } }[];
      return Response.json(
        {
          name: info?.team?.displayName,
          logo: info?.team?.logos?.[0]?.href,
          venue: info?.team?.franchise?.venue?.fullName,
          manager: roster?.coach?.[0] ? `${roster.coach[0].firstName ?? ""} ${roster.coach[0].lastName ?? ""}`.trim() : undefined,
          players: flat.filter((a) => a.id && a.displayName).map((a) => ({ id: a.id, name: a.displayName, number: a.jersey, pos: a.position?.abbreviation, age: a.age, country: a.citizenship, photo: a.headshot?.href })),
        },
        { headers: { "Cache-Control": "public, s-maxage=86400" } },
      );
    }

    if (op === "f1standings") {
      type DS = { position: string; points: string; wins: string; Driver: { givenName: string; familyName: string }; Constructors?: { name: string }[] };
      type CS = { position: string; points: string; wins: string; Constructor: { name: string } };
      const [dr, co] = await Promise.all([
        get<{ MRData?: { StandingsTable?: { StandingsLists?: { DriverStandings?: DS[] }[] } } }>("https://api.jolpi.ca/ergast/f1/current/driverStandings.json", 1800),
        get<{ MRData?: { StandingsTable?: { StandingsLists?: { ConstructorStandings?: CS[] }[] } } }>("https://api.jolpi.ca/ergast/f1/current/constructorStandings.json", 1800),
      ]);
      const out: F1Standings = {
        drivers: (dr?.MRData?.StandingsTable?.StandingsLists?.[0]?.DriverStandings ?? []).map((x) => ({
          pos: num(x.position),
          name: `${x.Driver.givenName} ${x.Driver.familyName}`,
          team: x.Constructors?.map((c) => c.name).join(" / ") ?? "",
          points: num(x.points),
          wins: num(x.wins),
        })),
        teams: (co?.MRData?.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings ?? []).map((x) => ({ pos: num(x.position), name: x.Constructor.name, points: num(x.points), wins: num(x.wins) })),
      };
      if (!out.drivers.length) throw new Error("Classifica F1 non disponibile");
      return Response.json(out, { headers: { "Cache-Control": "public, s-maxage=1800" } });
    }

    throw new Error("Richiesta non valida");
  } catch (e) {
    return fail(e, 502);
  }
}

/** Giorno (AAAA-MM-GG) di un istante, in ora italiana. */
const ROME_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" });
function romeDay(iso: string) {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : ROME_DAY.format(t);
}
/** AAAAMMGG spostato di n giorni. */
function ymdShift(ymd: string, n: number) {
  const t = Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + n);
  return new Date(t).toISOString().slice(0, 10).replace(/-/g, "");
}
