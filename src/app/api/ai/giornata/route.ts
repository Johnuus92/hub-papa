import { aiAvailable, chat } from "@/lib/server/ai";
import { requireUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";

export async function GET() {
  return Response.json({ available: aiAvailable() });
}

const SYSTEM = `Sei l'assistente personale di un hub domestico italiano. Ricevi in JSON la giornata dell'utente: appuntamenti, attività, abitudini, scadenze, meteo e mercati.
Scrivi un breve riassunto della giornata in italiano, cordiale e concreto, rivolto all'utente con il "tu".
Regole: massimo 4 frasi, niente elenchi, niente markdown, niente emoji. Metti prima le cose importanti o in ritardo, poi gli orari. Non inventare nulla che non sia nei dati. Se la giornata è libera dillo con leggerezza.`;

export async function POST(req: Request) {
  try {
    await requireUser(req);
    if (!aiAvailable()) return Response.json({ available: false, text: "" });
    const body = (await req.json()) as { day?: unknown };
    const day = JSON.stringify(body.day ?? {}).slice(0, 6000);
    const text = await chat(SYSTEM, day);
    return Response.json({ available: true, text: text.slice(0, 1200) });
  } catch (e) {
    return fail(e, 502);
  }
}
