import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

/** Titolo e immagine di un link Spotify tramite oEmbed pubblico. */
export async function GET(req: Request) {
  try {
    await requireUser(req);
    const url = param(req, "url", 500);
    if (!/^https:\/\/open\.spotify\.com\//.test(url)) throw new Error("Serve un link open.spotify.com");
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error("Link Spotify non riconosciuto");
    const d = (await res.json()) as { title?: string; thumbnail_url?: string };
    return Response.json({ title: d.title ?? "Spotify", thumb: d.thumbnail_url ?? null });
  } catch (e) {
    return fail(e);
  }
}
