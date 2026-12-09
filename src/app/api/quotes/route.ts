import { getQuotes } from "@/lib/server/quotes";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    await requireUser(req);
    const symbols = [...new Set(param(req, "symbols", 1500).split(",").map((s) => s.trim()).filter((s) => /^[\w.^=:-]{1,30}$/.test(s)))].slice(0, 60);
    return Response.json(await getQuotes(symbols));
  } catch (e) {
    return fail(e, 502);
  }
}
