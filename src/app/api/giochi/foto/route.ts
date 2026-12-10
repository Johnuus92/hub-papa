import { dayParam, MEDIA_CACHE, photoOfDay } from "@/lib/server/games";
import { fail } from "@/lib/server/respond";

// Pubblica (la usa un tag <img>): restituisce solo la foto del giorno, senza nome del file.
export async function GET(req: Request) {
  try {
    const { buf, type } = await photoOfDay(dayParam(req));
    return new Response(buf, { headers: { "Content-Type": type.startsWith("image/") ? type : "image/jpeg", "Cache-Control": MEDIA_CACHE } });
  } catch (e) {
    return fail(e, 502);
  }
}
