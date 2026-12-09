import { resolveChannel } from "@/lib/server/youtube";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    await requireUser(req);
    return Response.json(await resolveChannel(param(req, "q", 300)));
  } catch (e) {
    return fail(e);
  }
}
