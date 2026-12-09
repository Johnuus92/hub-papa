import { channelVideos } from "@/lib/server/youtube";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    await requireUser(req);
    return Response.json(await channelVideos(param(req, "channelId", 40)));
  } catch (e) {
    return fail(e, 502);
  }
}
