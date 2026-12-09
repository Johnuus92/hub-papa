import "server-only";
import { cacheLife } from "next/cache";
import type { ChannelInfo, Video } from "@/lib/feed-types";
import { getFeed } from "./feeds";
import { fetchText } from "./safe-fetch";

const KEY = process.env.YOUTUBE_API_KEY;
const API = "https://www.googleapis.com/youtube/v3";

async function api<T>(path: string, params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams({ ...params, key: KEY! });
  const res = await fetch(`${API}/${path}?${qs}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`YouTube ha risposto con errore ${res.status}`);
  return res.json() as Promise<T>;
}

interface ApiChannel {
  id: string;
  snippet: { title: string; thumbnails?: { default?: { url: string } } };
}

/** Riconosce: URL del canale (/@nome, /channel/UC…, /c/…), @nome, id UC…, oppure un nome da cercare (solo con chiave API). */
export async function resolveChannel(input: string): Promise<ChannelInfo> {
  const q = input.trim();
  let handle: string | null = null;
  let id: string | null = null;
  let url: string | null = null;

  const idMatch = q.match(/(UC[\w-]{22})/);
  if (idMatch) id = idMatch[1];
  else if (/^@[\w.-]+$/.test(q)) handle = q;
  else if (/youtube\.com|youtu\.be/i.test(q)) {
    url = /^https?:/i.test(q) ? q : `https://${q}`;
    const h = url.match(/youtube\.com\/(@[\w.-]+)/i);
    if (h) handle = h[1];
  }

  if (KEY) {
    if (id || handle) {
      const r = await api<{ items?: ApiChannel[] }>("channels", { part: "snippet", ...(id ? { id } : { forHandle: handle! }) });
      const c = r.items?.[0];
      if (c) return { channelId: c.id, title: c.snippet.title, thumb: c.snippet.thumbnails?.default?.url ?? null };
    }
    if (!url) {
      const r = await api<{ items?: { id: { channelId: string }; snippet: ApiChannel["snippet"] }[] }>("search", {
        part: "snippet",
        type: "channel",
        maxResults: "1",
        q,
      });
      const c = r.items?.[0];
      if (c) return { channelId: c.id.channelId, title: c.snippet.title, thumb: c.snippet.thumbnails?.default?.url ?? null };
      throw new Error("Nessun canale trovato");
    }
  }

  // Senza chiave: leggo la pagina pubblica del canale
  const pageUrl = id ? `https://www.youtube.com/channel/${id}` : handle ? `https://www.youtube.com/${handle}` : url;
  if (!pageUrl) throw new Error("Incolla il link del canale (es. youtube.com/@nomecanale) o il suo @nome");
  const { text: html } = await fetchText(pageUrl, "text/html");
  const channelId =
    html.match(/<meta itemprop="identifier" content="(UC[\w-]{22})"/)?.[1] ??
    html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] ??
    html.match(/"channelId":"(UC[\w-]{22})"/)?.[1];
  if (!channelId) throw new Error("Canale non trovato");
  const title = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ?? handle ?? channelId;
  const thumb = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? null;
  return { channelId, title: title.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"'), thumb };
}

/** Ultimi video di un canale: API ufficiale se c'è la chiave, altrimenti feed RSS pubblico. */
export async function channelVideos(channelId: string): Promise<Video[]> {
  "use cache";
  cacheLife("minutes");
  if (!/^UC[\w-]{22}$/.test(channelId)) throw new Error("Id canale non valido");

  if (KEY) {
    try {
      const r = await api<{
        items?: { snippet: { title: string; publishedAt: string; resourceId: { videoId: string }; thumbnails?: { medium?: { url: string } } } }[];
      }>("playlistItems", { part: "snippet", playlistId: "UU" + channelId.slice(2), maxResults: "15" });
      return (r.items ?? []).map((i) => ({
        id: i.snippet.resourceId.videoId,
        title: i.snippet.title,
        date: i.snippet.publishedAt,
        thumb: i.snippet.thumbnails?.medium?.url ?? `https://i.ytimg.com/vi/${i.snippet.resourceId.videoId}/mqdefault.jpg`,
      }));
    } catch {
      /* ripiego sul feed */
    }
  }

  const feed = await getFeed(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
  return feed.items.slice(0, 15).map((i) => {
    const vid = i.id.replace(/^yt:video:/, "") || new URL(i.link).searchParams.get("v") || "";
    return { id: vid, title: i.title, date: i.date, thumb: `https://i.ytimg.com/vi/${vid}/mqdefault.jpg` };
  });
}
