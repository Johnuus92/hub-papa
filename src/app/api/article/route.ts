import { getArticle } from "@/lib/server/article";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    await requireUser(req);
    return Response.json(await getArticle(param(req, "url")), {
      headers: { "Cache-Control": "private, max-age=600" },
    });
  } catch (e) {
    return fail(e, 502);
  }
}
