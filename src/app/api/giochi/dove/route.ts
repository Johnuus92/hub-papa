import { dayParam } from "@/lib/server/games";
import { roundsOfDay } from "@/lib/server/dovequando";
import { requireUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";

export const maxDuration = 120;

/** Le 5 manche del giorno di «Dove e quando» (salvate sul database: uguali per tutti). */
export async function GET(req: Request) {
  try {
    const u = req.headers.get("authorization") ? await requireUser(req).catch(() => null) : null;
    const rounds = await roundsOfDay(dayParam(req), u);
    return Response.json({ rounds }, { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (e) {
    return fail(e, 502);
  }
}
