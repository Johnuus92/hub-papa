import { resolveChannel } from "@/lib/server/youtube";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    return Response.json(await resolveChannel(param(req, "q", 300)));
  } catch (e) {
    return fail(e);
  }
}
