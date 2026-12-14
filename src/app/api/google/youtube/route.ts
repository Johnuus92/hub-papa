import { requireSignedIn } from "@/lib/server/auth";
import { gapi } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";
import type { ChannelInfo } from "@/lib/feed-types";

interface SubsPage {
  nextPageToken?: string;
  items?: { snippet?: { title?: string; resourceId?: { channelId?: string }; thumbnails?: { default?: { url?: string }; medium?: { url?: string } } } }[];
}

/** Iscrizioni ai canali dell'account YouTube collegato (sola lettura). Costa 1 unità di quota per pagina da 50. */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const out: ChannelInfo[] = [];
    let token = "";
    for (let page = 0; page < 20; page++) {
      const qs = new URLSearchParams({ part: "snippet", mine: "true", maxResults: "50", order: "alphabetical", ...(token ? { pageToken: token } : {}) });
      const d = await gapi<SubsPage>(u, `https://www.googleapis.com/youtube/v3/subscriptions?${qs}`, {}, "youtube");
      for (const it of d.items ?? []) {
        const id = it.snippet?.resourceId?.channelId;
        if (id) out.push({ channelId: id, title: it.snippet?.title ?? id, thumb: it.snippet?.thumbnails?.medium?.url ?? it.snippet?.thumbnails?.default?.url ?? null });
      }
      if (!d.nextPageToken) break;
      token = d.nextPageToken;
    }
    return Response.json(out, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 403) return Response.json({ error: "YouTube non risponde: va attivata la «YouTube Data API v3» nel progetto Google Cloud, oppure manca il permesso (ricollega YouTube)." }, { status: 403 });
    return fail(e);
  }
}
