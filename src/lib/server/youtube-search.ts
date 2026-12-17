import "server-only";
import type { AuthUser } from "./auth";
import { gapi } from "./google";

/**
 * Ricerca su YouTube con l'API ufficiale (YouTube Data API v3).
 * Con YOUTUBE_API_KEY usa la chiave; altrimenti l'account YouTube collegato dall'utente
 * (quello già usato per importare le iscrizioni). Costo: 100 unità a ricerca + 1-2 per i dettagli,
 * su 10.000 al giorno gratis → circa 90 ricerche al giorno.
 */
const KEY = process.env.YOUTUBE_API_KEY;
const API = "https://www.googleapis.com/youtube/v3/";

export interface FoundVideo {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  date: string | null;
  thumb: string;
  duration: string | null; // «12:05», «1:02:10», null se in diretta
  views: number | null;
  live: boolean;
}
export interface FoundChannel {
  channelId: string;
  title: string;
  thumb: string | null;
  description: string;
  subscribers: number | null;
  videos: number | null;
}

async function yt<T>(u: AuthUser | null, path: string, params: Record<string, string>): Promise<T> {
  if (KEY) {
    const r = await fetch(`${API}${path}?${new URLSearchParams({ ...params, key: KEY })}`, { signal: AbortSignal.timeout(10_000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((d as { error?: { message?: string } }).error?.message ?? `YouTube ${r.status}`);
    return d as T;
  }
  if (!u) throw new Error("Per cercare su YouTube serve l'accesso all'hub");
  return gapi<T>(u, `${API}${path}?${new URLSearchParams(params)}`, {}, "youtube");
}

const unescape = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** PT1H2M10S → 1:02:10 */
export function isoDuration(iso: string | undefined): string | null {
  const m = iso?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const h = Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0);
  const min = Number(m[3] ?? 0);
  const s = Number(m[4] ?? 0);
  if (!h && !min && !s) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(min)}:${pad(s)}` : `${min}:${pad(s)}`;
}

interface SearchRes {
  nextPageToken?: string;
  items?: {
    id: { kind: string; videoId?: string; channelId?: string };
    snippet: { title: string; description: string; channelId: string; channelTitle: string; publishedAt: string; liveBroadcastContent?: string; thumbnails?: Record<string, { url: string }> };
  }[];
}

export async function searchYouTube(u: AuthUser | null, q: string, type: "tutto" | "video" | "canali", pageToken = "", order = "relevance") {
  const d = await yt<SearchRes>(u, "search", {
    part: "snippet",
    q,
    type: type === "video" ? "video" : type === "canali" ? "channel" : "video,channel",
    maxResults: type === "canali" ? "12" : "24",
    regionCode: "IT",
    relevanceLanguage: "it",
    safeSearch: "moderate",
    order: ["relevance", "date", "viewCount"].includes(order) ? order : "relevance",
    ...(pageToken ? { pageToken } : {}),
  });
  const items = d.items ?? [];
  const vIds = items.map((i) => i.id.videoId).filter(Boolean) as string[];
  const cIds = items.map((i) => i.id.channelId).filter(Boolean) as string[];

  // dettagli (1 unità ciascuno): durata e visualizzazioni, iscritti dei canali
  const [vd, cd] = await Promise.all([
    vIds.length
      ? yt<{ items?: { id: string; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } }[] }>(u, "videos", { part: "contentDetails,statistics", id: vIds.join(",") }).catch(() => ({ items: [] }))
      : { items: [] },
    cIds.length
      ? yt<{ items?: { id: string; statistics?: { subscriberCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean } }[] }>(u, "channels", { part: "statistics", id: cIds.join(",") }).catch(() => ({ items: [] }))
      : { items: [] },
  ]);
  const vMap = new Map((vd.items ?? []).map((x) => [x.id, x]));
  const cMap = new Map((cd.items ?? []).map((x) => [x.id, x]));

  const videos: FoundVideo[] = [];
  const channels: FoundChannel[] = [];
  for (const i of items) {
    const th = i.snippet.thumbnails ?? {};
    if (i.id.videoId) {
      const x = vMap.get(i.id.videoId);
      const live = i.snippet.liveBroadcastContent === "live";
      videos.push({
        id: i.id.videoId,
        title: unescape(i.snippet.title),
        channelId: i.snippet.channelId,
        channelTitle: unescape(i.snippet.channelTitle),
        date: i.snippet.publishedAt ?? null,
        thumb: th.medium?.url ?? `https://i.ytimg.com/vi/${i.id.videoId}/mqdefault.jpg`,
        duration: live ? null : isoDuration(x?.contentDetails?.duration),
        views: x?.statistics?.viewCount ? Number(x.statistics.viewCount) : null,
        live,
      });
    } else if (i.id.channelId) {
      const st = cMap.get(i.id.channelId)?.statistics;
      channels.push({
        channelId: i.id.channelId,
        title: unescape(i.snippet.title),
        thumb: th.medium?.url ?? th.default?.url ?? null,
        description: unescape(i.snippet.description ?? ""),
        subscribers: st && !st.hiddenSubscriberCount && st.subscriberCount ? Number(st.subscriberCount) : null,
        videos: st?.videoCount ? Number(st.videoCount) : null,
      });
    }
  }
  return { videos, channels, next: d.nextPageToken ?? null };
}
