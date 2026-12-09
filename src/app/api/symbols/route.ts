import { searchSymbols } from "@/lib/server/quotes";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    return Response.json(await searchSymbols(param(req, "q", 100)));
  } catch (e) {
    return fail(e, 502);
  }
}
