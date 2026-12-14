import { nowPlaying } from "@/lib/server/icy";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

export const maxDuration = 15;

/** Titolo in onda di una radio (metadati ICY del flusso). */
export async function GET(req: Request) {
  try {
    await requireUser(req);
    return Response.json(await nowPlaying(param(req, "url")), { headers: { "Cache-Control": "public, s-maxage=45" } });
  } catch (e) {
    return fail(e, 502);
  }
}
