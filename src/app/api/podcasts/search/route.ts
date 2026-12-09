import type { PodcastResult } from "@/lib/feed-types";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

/** Ricerca podcast nell'archivio pubblico di Apple Podcasts (gratuito, senza chiave). */
export async function GET(req: Request) {
  try {
    await requireUser(req);
    const q = param(req, "q", 200);
    const qs = new URLSearchParams({ media: "podcast", entity: "podcast", term: q, country: "IT", limit: "12" });
    const res = await fetch(`https://itunes.apple.com/search?${qs}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Ricerca podcast: errore ${res.status}`);
    const data = (await res.json()) as {
      results: { collectionName: string; artistName: string; feedUrl?: string; artworkUrl100?: string }[];
    };
    const out: PodcastResult[] = data.results
      .filter((r) => r.feedUrl)
      .map((r) => ({ title: r.collectionName, author: r.artistName, feedUrl: r.feedUrl!, artwork: r.artworkUrl100 ?? null }));
    return Response.json(out);
  } catch (e) {
    return fail(e, 502);
  }
}
