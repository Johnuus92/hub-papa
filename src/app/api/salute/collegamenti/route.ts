import { requireSignedIn } from "@/lib/server/auth";
import { getLinks, secretConfigured, unlinkProvider, whoopConfigured } from "@/lib/server/health";
import { fail } from "@/lib/server/respond";

/** Stato dei collegamenti Whoop e Garmin (senza segreti). */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const links = await getLinks(u);
    return Response.json({
      whoopReady: whoopConfigured(),
      garminReady: secretConfigured(),
      links: links.map((l) => ({ provider: l.provider, connected: !!l.secret_enc, label: l.label, syncedAt: l.synced_at, error: l.last_error })),
    });
  } catch (e) {
    return fail(e);
  }
}

/** Scollega Whoop o Garmin; con «dati=1» cancella anche i dati già letti. */
export async function DELETE(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const q = new URL(req.url).searchParams;
    const p = q.get("fonte");
    if (p !== "whoop" && p !== "garmin") throw new Error("Fonte non valida");
    await unlinkProvider(u, p, q.get("dati") === "1");
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
