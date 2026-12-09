import { discoverFeed } from "@/lib/server/feeds";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    await requireUser(req);
    return Response.json(await discoverFeed(param(req, "url")));
  } catch (e) {
    return fail(e);
  }
}
