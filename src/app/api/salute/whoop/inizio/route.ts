import { requireSignedIn } from "@/lib/server/auth";
import { whoopStart } from "@/lib/server/health";
import { fail } from "@/lib/server/respond";

/** Indirizzo di Whoop dove dare il permesso di lettura. */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    return Response.json({ url: await whoopStart(u, new URL(req.url).origin) });
  } catch (e) {
    return fail(e);
  }
}
