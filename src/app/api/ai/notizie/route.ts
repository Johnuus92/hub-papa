import { aiAvailable, chat } from "@/lib/server/ai";
import { requireUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";

export const maxDuration = 30;

const SYSTEM = `Sei il redattore di un notiziario personale in italiano. Ricevi in JSON un elenco numerato di articoli usciti nelle ultime ore da varie testate (titolo, breve sommario, testata).
Scegli le notizie principali della giornata: quelle più importanti e quelle riprese da più testate. Raggruppa gli articoli che parlano dello stesso fatto.
Rispondi SOLO con JSON valido, senza testo attorno, in questa forma:
{"notizie":[{"titolo":"...","sintesi":"...","tema":"...","articoli":[0,3]}]}
Regole: da 5 a 8 notizie, dalla più importante. "titolo" breve e chiaro (massimo 12 parole). "sintesi" di 1 o 2 frasi, fattuale, senza opinioni. "tema" una parola tra: Mercati, Economia, Politica, Mondo, Geopolitica, Italia, Tecnologia, Sport, Cultura, Altro. "articoli" sono gli indici degli articoli usati. Tutto in italiano. Non inventare fatti che non sono negli articoli.`;

interface In {
  t: string;
  s?: string;
  f: string;
}

export async function POST(req: Request) {
  try {
    await requireUser(req);
    if (!aiAvailable()) return Response.json({ available: false, items: [] });
    const body = (await req.json()) as { items?: In[] };
    const list = (Array.isArray(body.items) ? body.items : []).slice(0, 80).map((x, i) => ({ n: i, titolo: String(x.t ?? "").slice(0, 200), sommario: String(x.s ?? "").slice(0, 220), testata: String(x.f ?? "").slice(0, 60) }));
    if (list.length < 3) return Response.json({ available: true, items: [] });
    type Out = { notizie?: { titolo?: string; sintesi?: string; tema?: string; articoli?: number[] }[] };
    // risposta in formato JSON garantito; se comunque non si legge, un secondo tentativo
    let d: Out | null = null;
    for (let attempt = 0; attempt < 2 && !d; attempt++) {
      const text = await chat(SYSTEM, JSON.stringify(list), 2500, true);
      try {
        d = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Out;
      } catch {
        d = null;
      }
    }
    if (!d) throw new Error("L'IA ha risposto in modo illeggibile, riprova tra poco");
    const items = (d.notizie ?? [])
      .filter((x) => x.titolo)
      .slice(0, 8)
      .map((x) => ({
        title: String(x.titolo).slice(0, 160),
        text: String(x.sintesi ?? "").slice(0, 400),
        topic: String(x.tema ?? "Altro").slice(0, 20),
        refs: (Array.isArray(x.articoli) ? x.articoli : []).filter((n) => Number.isInteger(n) && n >= 0 && n < list.length).slice(0, 6),
      }));
    return Response.json({ available: true, items });
  } catch (e) {
    return fail(e, 502);
  }
}
