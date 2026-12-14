import { nowPlaying } from "@/lib/server/icy";
import { onAir } from "@/lib/server/palinsesto";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

export const maxDuration = 15;

/** Titolo in onda di una radio (metadati ICY del flusso). */
export async function GET(req: Request) {
  try {
    await requireUser(req);
    const name = new URL(req.url).searchParams.get("name") ?? "";
    // titolo dal flusso e, se c'è il nome, programma dal palinsesto: si cercano insieme
    const [np, pal] = await Promise.all([nowPlaying(param(req, "url")), name ? onAir(name).catch(() => null) : Promise.resolve(null)]);
    const out = { ...np, ...(pal ? { program: pal.show, since: pal.since, ...(pal.host ? { host: pal.host } : {}), ...(pal.next ? { next: pal.next } : {}) } : {}) };
    return Response.json(out, { headers: { "Cache-Control": "public, s-maxage=45" } });
  } catch (e) {
    return fail(e, 502);
  }
}
