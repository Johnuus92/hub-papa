import { dayParam, MEDIA_CACHE, songOfDay } from "@/lib/server/games";
import { fail } from "@/lib/server/respond";

// Pubblica (la usa un tag <audio>): restituisce solo l'anteprima del giorno, senza titolo.
export async function GET(req: Request) {
  try {
    const { buf } = await songOfDay(dayParam(req));
    return new Response(buf, { headers: { "Content-Type": "audio/mp4", "Content-Length": String(buf.byteLength), "Cache-Control": MEDIA_CACHE } });
  } catch (e) {
    return fail(e, 502);
  }
}
