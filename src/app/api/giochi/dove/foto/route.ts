import { MEDIA_CACHE } from "@/lib/server/games";
import { commonsPhoto } from "@/lib/server/dovequando";
import { fail } from "@/lib/server/respond";

// Riserva per quando il browser non carica la foto direttamente da Wikimedia.
export async function GET(req: Request) {
  try {
    const file = new URL(req.url).searchParams.get("file") ?? "";
    const { buf, type } = await commonsPhoto(file);
    return new Response(buf, { headers: { "Content-Type": type.startsWith("image/") ? type : "image/jpeg", "Cache-Control": MEDIA_CACHE } });
  } catch (e) {
    return fail(e, 502);
  }
}
