import { requireUser } from "@/lib/server/auth";
import { searchYouTube } from "@/lib/server/youtube-search";
import { fail, param } from "@/lib/server/respond";

/** Cerca video e canali su YouTube. ?q=…&tipo=tutto|video|canali&ordine=relevance|date|viewCount&pagina=token */
export async function GET(req: Request) {
  try {
    const u = await requireUser(req);
    const sp = new URL(req.url).searchParams;
    const tipo = sp.get("tipo");
    const type = tipo === "video" || tipo === "canali" ? tipo : "tutto";
    const res = await searchYouTube(u, param(req, "q", 200), type, (sp.get("pagina") ?? "").slice(0, 100), sp.get("ordine") ?? "relevance");
    return Response.json(res, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 403) return Response.json({ error: "YouTube non risponde: va attivata la «YouTube Data API v3» nel progetto Google Cloud, oppure è finita la quota gratuita di oggi (riprova domani)." }, { status: 403 });
    if ((e as Error).name === "NotLinked") return Response.json({ error: "Per cercare su YouTube collega prima il tuo account YouTube (pulsante «Importa iscrizioni» qui sotto).", notLinked: true }, { status: 409 });
    return fail(e, 502);
  }
}
