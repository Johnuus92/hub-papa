import "server-only";
import { XMLParser } from "fast-xml-parser";
import { LEAGUES, leagueOf } from "@/lib/sport";
import type { HubState } from "@/lib/types";
import type { LiveEv } from "./push-plan";

/** Fonti esterne lette dal server delle notifiche: tabellone ESPN e feed di YouTube e dei podcast (tutti pubblici e gratuiti). */

const ESPN = "https://site.api.espn.com/apis/site/v2/sports";
const SPORT_KEY: Record<string, string> = { soccer: "calcio", basketball: "basket", football: "football-americano", hockey: "hockey", baseball: "baseball" };
/** Leghe guardate quando di una squadra si conosce solo il nome (preferiti presi da Sofascore). */
const DEFAULT_LEAGUES: Record<string, string[]> = {
  calcio: ["ita.1", "ita.2", "ita.coppa_italia", "uefa.champions", "uefa.europa", "uefa.europa.conf", "eng.1", "esp.1", "ger.1", "fra.1"],
  basket: ["nba"],
  "football-americano": ["nfl"],
  hockey: ["nhl"],
  baseball: ["mlb"],
};

export function leaguesFor(sports: string[], known: string[]) {
  const out = new Set(known.filter((l) => leagueOf(l)));
  for (const s of sports) for (const l of DEFAULT_LEAGUES[s] ?? []) out.add(l);
  return [...out].filter((l) => LEAGUES.some((x) => x.slug === l));
}

interface EspnComp { team?: { id?: string; displayName?: string; shortDisplayName?: string }; homeAway?: string; score?: string }
interface EspnEvent { id: string; date: string; status?: { type?: { state?: string; shortDetail?: string } }; competitions?: { status?: { type?: { state?: string; shortDetail?: string } }; competitors?: EspnComp[] }[] }

/** Partite del giorno di una lega (il «giorno corrente» di ESPN). */
export async function espnToday(league: string): Promise<LiveEv[]> {
  const l = leagueOf(league);
  if (!l) return [];
  const r = await fetch(`${ESPN}/${l.sport}/${league}/scoreboard`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!r.ok) return [];
  const d = (await r.json()) as { leagues?: { name?: string }[]; events?: EspnEvent[] };
  const comp = d.leagues?.[0]?.name ?? l.name;
  const out: LiveEv[] = [];
  for (const e of d.events ?? []) {
    const c = e.competitions?.[0];
    const st = c?.status?.type ?? e.status?.type;
    const home = c?.competitors?.find((x) => x.homeAway === "home");
    const away = c?.competitors?.find((x) => x.homeAway === "away");
    if (!home?.team || !away?.team) continue;
    const state = st?.state === "in" ? "in" : st?.state === "post" ? "post" : "pre";
    out.push({
      id: `e:${league}:${e.id}`,
      league,
      sport: SPORT_KEY[l.sport] ?? "calcio",
      state,
      status: st?.shortDetail ?? "",
      date: e.date,
      comp,
      home: { id: `e:${league}:${home.team.id}`, name: home.team.displayName ?? home.team.shortDisplayName ?? "", score: state === "pre" ? undefined : home.score },
      away: { id: `e:${league}:${away.team.id}`, name: away.team.displayName ?? away.team.shortDisplayName ?? "", score: state === "pre" ? undefined : away.score },
    });
  }
  return out;
}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", isArray: (n) => n === "item" || n === "entry" });
const str = (v: unknown): string => (v == null ? "" : typeof v === "object" ? String((v as Record<string, unknown>)["#text"] ?? "") : String(v));

export interface MediaItem { id: string; title: string; date: number }

async function feed(url: string): Promise<MediaItem[]> {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "HubPersonale/1.0 (notifiche)" } });
  if (!r.ok) return [];
  const doc = xml.parse(await r.text()) as { feed?: { entry?: Record<string, unknown>[] }; rss?: { channel?: { item?: Record<string, unknown>[] } } };
  const entries = doc.feed?.entry ?? [];
  if (entries.length)
    return entries.slice(0, 10).map((e) => ({ id: str(e["yt:videoId"]) || str(e.id), title: str(e.title), date: Date.parse(str(e.published) || str(e.updated)) || 0 }));
  return (doc.rss?.channel?.item ?? []).slice(0, 10).map((i) => ({ id: str(i.guid) || str(i.link) || str(i.title), title: str(i.title), date: Date.parse(str(i.pubDate)) || 0 }));
}

/** Feed da controllare per un utente: prima i canali aggiunti a mano, poi quelli importati (max 40). */
export function mediaFeeds(s: Partial<HubState>): { url: string; label: string; kind: "video" | "podcast" }[] {
  const chans = [...(s.media?.channels ?? [])].sort((a, b) => Number(!!a.sub) - Number(!!b.sub));
  return [
    ...chans.map((c) => ({ url: `https://www.youtube.com/feeds/videos.xml?channel_id=${c.channelId}`, label: c.title, kind: "video" as const })),
    ...(s.media?.podcasts ?? []).map((p) => ({ url: p.feedUrl, label: p.title, kind: "podcast" as const })),
  ].slice(0, 40);
}

const cache = new Map<string, Promise<MediaItem[]>>();
export function readFeed(url: string) {
  if (!cache.has(url)) cache.set(url, feed(url).catch(() => []));
  return cache.get(url)!;
}
export const clearFeeds = () => cache.clear();
