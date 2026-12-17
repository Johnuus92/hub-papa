import { requireSignedIn } from "@/lib/server/auth";
import { garminLink, syncAll } from "@/lib/server/health";
import { fail } from "@/lib/server/respond";

export const maxDuration = 60;

/** Collega Garmin con la chiave personale creata in Garmin Connect, poi legge l'ultimo mese. */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const { key } = (await req.json()) as { key?: string };
    await garminLink(u, key ?? "");
    return Response.json({ ok: true, sync: await syncAll(u, { force: true, days: 30 }) });
  } catch (e) {
    return fail(e);
  }
}
