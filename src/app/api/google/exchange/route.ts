import { requireSignedIn } from "@/lib/server/auth";
import { linkAccount } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";

export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const { code } = (await req.json()) as { code?: string };
    if (!code) throw new Error("Codice mancante");
    const origin = new URL(req.url).origin;
    return Response.json(await linkAccount(u, code, `${origin}/google/collegato`));
  } catch (e) {
    return fail(e);
  }
}
