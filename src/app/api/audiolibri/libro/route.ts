import { getBook } from "@/lib/server/librivox";
import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    await requireUser(req);
    return Response.json(await getBook(param(req, "id", 20)));
  } catch (e) {
    return fail(e, 502);
  }
}
