import { competitionsFor, leagueOf } from "@/lib/sport";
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

async function get<T>(url: string): Promise<T | null> {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(12000), next: { revalidate: 3600 } });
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

    throw new Error("Richiesta non valida");
  } catch (e) {
    return fail(e, 502);
  }
}
