import { requireSignedIn } from "@/lib/server/auth";
import { authUrl, googleConfigured } from "@/lib/server/google";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    await requireSignedIn(req);
    if (!googleConfigured()) throw new Error("Collegamento Google non configurato sul server (vedi la guida)");
    const state = param(req, "state", 100);
    const origin = new URL(req.url).origin;
    const kind = new URL(req.url).searchParams.get("kind") === "youtube" ? "youtube" : "main";
    return Response.json({ url: authUrl(`${origin}/google/collegato`, state, kind) });
  } catch (e) {
    return fail(e);
  }
}
