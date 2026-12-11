import { dayParam } from "@/lib/server/games";
import { roundsOfDay } from "@/lib/server/dovequando";
import { fail } from "@/lib/server/respond";

export const maxDuration = 60;

/** Le 5 manche del giorno di «Dove e quando». */
export async function GET(req: Request) {
  try {
    const rounds = await roundsOfDay(dayParam(req));
    return Response.json({ rounds }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
  } catch (e) {
    return fail(e, 502);
  }
}
