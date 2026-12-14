import { requireSignedIn } from "@/lib/server/auth";
import { linkAccount } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";

export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const { code, kind } = (await req.json()) as { code?: string; kind?: string };
    if (!code) throw new Error("Codice mancante");
    const origin = new URL(req.url).origin;
    return Response.json(await linkAccount(u, code, `${origin}/google/collegato`, kind === "youtube" ? "youtube" : "main"));
  } catch (e) {
    return fail(e);
  }
}
