import { dayParam } from "@/lib/server/games";
import { roundsOfDay } from "@/lib/server/dovequando";
import { fail } from "@/lib/server/respond";

/** Le 5 manche del giorno di «Dove e quando» (le foto arrivano da /api/giochi/dove/foto). */
export async function GET(req: Request) {
  try {
    const day = dayParam(req);
    const rounds = (await roundsOfDay(day)).map(({ file: _f, ...r }) => (void _f, r));
    return Response.json({ rounds }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
  } catch (e) {
    return fail(e, 502);
  }
}
