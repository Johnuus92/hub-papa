import { channelVideos } from "@/lib/server/youtube";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    return Response.json(await channelVideos(param(req, "channelId", 40)));
  } catch (e) {
    return fail(e, 502);
  }
}
