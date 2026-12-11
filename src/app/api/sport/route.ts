import { competitionsFor, leagueOf, type F1Standings, type LiveMatch, type MatchDetail, type MatchEvent, type StandingRow, type StandingTable } from "@/lib/sport";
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
const SPORTS = new Set(["soccer", "basketball", "football"]);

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
  stats?: { name: string; value?: number; displayValue?: string }[];
}
interface EspnStandingNode {
  name?: string;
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

function tables(node: EspnStandingNode, out: StandingTable[], fallback: string) {
  const entries = node.standings?.entries;
  if (entries?.length) {
    const rows: StandingRow[] = entries.map((e, i) => {
      const st = Object.fromEntries((e.stats ?? []).map((x) => [x.name, x]));
      const v = (k: string) => num(st[k]?.value);
      const gf = v("pointsFor");
      const ga = v("pointsAgainst");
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
        ...(st.winPercent ? { pct: st.winPercent.displayValue ?? String(v("winPercent")) } : {}),
        ...(e.note?.color && e.note.description ? { zone: { color: e.note.color.startsWith("#") ? e.note.color : `#${e.note.color}`, label: zoneIt(e.note.description) } } : {}),
      };
    });
    rows.sort((a, b) => a.rank - b.rank);
    out.push({ name: node.name ?? fallback, rows });
  }
  for (const c of node.children ?? []) tables(c, out, fallback);
}

const STAT_IT: Record<string, string> = {
  possessionPct: "Possesso palla",
  totalShots: "Tiri totali",
  shotsOnTarget: "Tiri in porta",
  wonCorners: "Calci d'angolo",
  offsides: "Fuorigioco",
  foulsCommitted: "Falli",
  yellowCards: "Ammonizioni",
  redCards: "Espulsioni",
  saves: "Parate",
  totalPasses: "Passaggi",
  accuratePasses: "Passaggi riusciti",
  totalTackles: "Contrasti",
  // basket
  fieldGoalPct: "Tiri dal campo %",
  threePointFieldGoalPct: "Tiri da 3 %",
  freeThrowPct: "Tiri liberi %",
  totalRebounds: "Rimbalzi",
  assists: "Assist",
  steals: "Palle rubate",
  blocks: "Stoppate",
  turnovers: "Palle perse",
  // football americano
  totalYards: "Yard totali",
  netPassingYards: "Yard su passaggio",
  rushingYards: "Yard su corsa",
  firstDowns: "Primi down",
  possessionTime: "Possesso",
};

function eventKind(t: string): MatchEvent["kind"] | null {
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
      if (!l || !/^\d{8}$/.test(date)) throw new Error("Richiesta non valida");
      const d = await get<{ events?: (EspnEvent & { status?: EspnStatus; competitions?: { status?: EspnStatus; competitors?: EspnCompetitor[] }[] })[] }>(
        `${ESPN}/${l.sport}/${league}/scoreboard?dates=${date}`,
        20,
      );
      const list = (d?.events ?? [])
        .map((e) => toLive(e.id, e.date, league, e.competitions?.[0]?.status ?? e.status, e.competitions?.[0]?.competitors))
        .filter((x): x is LiveMatch => !!x)
        .sort((a, b) => a.date.localeCompare(b.date));
      const live = list.some((m) => m.state === "in");
      return Response.json(list, { headers: { "Cache-Control": `public, s-maxage=${live ? 20 : 120}` } });
    }

    if (op === "standings") {
      const league = sp.get("league") ?? "";
      const l = leagueOf(league);
      if (!l) throw new Error("Campionato non disponibile");
      const d = await get<EspnStandingNode>(`https://site.api.espn.com/apis/v2/sports/${l.sport}/${league}/standings`, 900);
      const out: StandingTable[] = [];
      if (d) tables(d, out, l.name);
      if (!out.length) throw new Error("Classifica non disponibile per questa competizione");
      return Response.json(out, { headers: { "Cache-Control": "public, s-maxage=900" } });
    }

    if (op === "summary") {
      const league = sp.get("league") ?? "";
      const id = sp.get("id") ?? "";
      const l = leagueOf(league);
      if (!l || !/^\d{1,12}$/.test(id)) throw new Error("Partita non valida");
      const d = await get<{
        header?: { competitions?: { date: string; status?: EspnStatus; competitors?: EspnCompetitor[] }[] };
        gameInfo?: { venue?: { fullName?: string; address?: { city?: string } } };
        keyEvents?: { type?: { type?: string; text?: string }; clock?: { displayValue?: string }; team?: { id?: string }; text?: string; shortText?: string; participants?: { athlete?: { displayName?: string } }[] }[];
        boxscore?: { teams?: { homeAway?: string; team?: { id?: string }; statistics?: { name: string; label?: string; displayValue?: string }[] }[] };
        rosters?: { homeAway?: string; formation?: string; roster?: { starter?: boolean; subbedIn?: boolean; jersey?: string; athlete?: { displayName?: string }; position?: { abbreviation?: string } }[] }[];
      }>(`${ESPN}/${l.sport}/${league}/summary?event=${id}`, 20);
      const c = d?.header?.competitions?.[0];
      const base = c ? toLive(id, c.date, league, c.status, c.competitors) : null;
      if (!base) throw new Error("Partita non trovata");
      const sideOf = (teamId?: string) => (teamId && teamId === base.home.id ? "home" : teamId && teamId === base.away.id ? "away" : null);
      const events: MatchEvent[] = [];
      for (const k of d?.keyEvents ?? []) {
        const kind = eventKind(`${k.type?.type ?? ""} ${k.type?.text ?? ""}`);
        if (!kind) continue;
        const names = (k.participants ?? []).map((p) => p.athlete?.displayName).filter(Boolean) as string[];
        // ESPN scrive «X replaces Y»: X entra, Y esce
        const sub = /([^.,]+?) replaces ([^.,]+)/.exec(k.text ?? "");
        const text =
          kind === "cambio"
            ? sub ? `Entra ${sub[1].trim()}, esce ${sub[2].trim()}` : names.length ? `Cambio: ${names.join(" ⇄ ")}` : KIND_IT[kind]
            : names.length ? `${KIND_IT[kind]}: ${names[0]}` : KIND_IT[kind];
        events.push({ minute: k.clock?.displayValue ?? "", kind, text, side: sideOf(k.team?.id) });
      }
      const bt = d?.boxscore?.teams ?? [];
      const hb = bt.find((t) => t.homeAway === "home" || t.team?.id === base.home.id);
      const ab = bt.find((t) => t.homeAway === "away" || t.team?.id === base.away.id);
      const stats: MatchDetail["stats"] = [];
      for (const s of hb?.statistics ?? []) {
        const label = STAT_IT[s.name];
        const other = ab?.statistics?.find((x) => x.name === s.name);
        if (!label || !other || s.displayValue === undefined) continue;
        const pct = s.name === "possessionPct" ? "%" : "";
        stats.push({ label, home: `${s.displayValue}${pct}`, away: `${other.displayValue ?? ""}${pct}` });
      }
      const lineups: MatchDetail["lineups"] = (d?.rosters ?? [])
        .filter((r) => r.homeAway === "home" || r.homeAway === "away")
        .map((r) => {
          const name = (p: NonNullable<typeof r.roster>[number]) => [p.jersey, p.athlete?.displayName].filter(Boolean).join(" ");
          return {
            side: r.homeAway as "home" | "away",
            formation: r.formation,
            starters: (r.roster ?? []).filter((p) => p.starter).map(name),
            bench: (r.roster ?? []).filter((p) => !p.starter).map(name),
          };
        })
        .filter((r) => r.starters.length);
      const v = d?.gameInfo?.venue;
      const detail: MatchDetail = {
        ...base,
        competition: l.name,
        venue: [v?.fullName, v?.address?.city].filter(Boolean).join(", ") || undefined,
        events,
        stats,
        lineups,
      };
      return Response.json(detail, { headers: { "Cache-Control": `public, s-maxage=${base.state === "in" ? 20 : 300}` } });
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
