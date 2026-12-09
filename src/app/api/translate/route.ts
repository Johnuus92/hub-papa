import { translateToItalian, translationAvailable } from "@/lib/server/translate";
import { requireUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";

export async function GET() {
  return Response.json({ available: translationAvailable() });
}

export async function POST(req: Request) {
  try {
    await requireUser(req);
    const body = (await req.json()) as { texts?: unknown };
    const texts = Array.isArray(body.texts) ? body.texts.filter((t): t is string => typeof t === "string").slice(0, 100).map((t) => t.slice(0, 1500)) : [];
    if (!translationAvailable()) return Response.json({ available: false, translations: texts });
    return Response.json({ available: true, translations: await translateToItalian(texts) });
  } catch (e) {
    return fail(e, 502);
  }
}
