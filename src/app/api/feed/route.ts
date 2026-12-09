import { getFeed } from "@/lib/server/feeds";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    return Response.json(await getFeed(param(req, "url")));
  } catch (e) {
    return fail(e, 502);
  }
}
