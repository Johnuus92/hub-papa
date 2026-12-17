import { requireSignedIn } from "@/lib/server/auth";
import { syncAll } from "@/lib/server/health";
import { fail } from "@/lib/server/respond";

export const maxDuration = 60;

/** Legge i dati nuovi da Whoop e Garmin (se collegati). «forza=1» ignora la pausa di 30 minuti. */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const q = new URL(req.url).searchParams;
    const days = Number(q.get("giorni")) || undefined;
    return Response.json(await syncAll(u, { force: q.get("forza") === "1", days: days ? Math.min(Math.max(days, 1), 90) : undefined }));
  } catch (e) {
    return fail(e);
  }
}
