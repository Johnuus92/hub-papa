import { dayParam, MEDIA_CACHE } from "@/lib/server/games";
import { roundPhoto } from "@/lib/server/dovequando";
import { fail } from "@/lib/server/respond";

// Pubblica (la usa un tag <img>): foto della manche n del giorno, senza nome del file.
export async function GET(req: Request) {
  try {
    const n = Number(new URL(req.url).searchParams.get("n"));
    if (!Number.isInteger(n) || n < 0 || n > 9) throw new Error("Manche non valida");
    const { buf, type } = await roundPhoto(dayParam(req), n);
    return new Response(buf, { headers: { "Content-Type": type.startsWith("image/") ? type : "image/jpeg", "Cache-Control": MEDIA_CACHE } });
  } catch (e) {
    return fail(e, 502);
  }
}
