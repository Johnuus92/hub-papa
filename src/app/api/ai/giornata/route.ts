import { aiAvailable, chat } from "@/lib/server/ai";
import { requireUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";

export async function GET() {
  return Response.json({ available: aiAvailable() });
}

const SYSTEM = `Sei l'assistente personale di un hub domestico italiano. Ricevi in JSON la giornata dell'utente raccolta da tutto l'hub: appuntamenti del calendario (anche ferie, permessi e turni di lavoro, festività, eventi condivisi), attività e abitudini, cose rimaste indietro, pacchi in arrivo, partite delle sue squadre preferite (concluse da poco o in programma oggi) e, il lunedì, chi ha vinto i giochi della settimana scorsa.
Scrivi un breve riassunto della giornata in italiano, cordiale e concreto, rivolto all'utente con il "tu".
Regole: massimo 6 frasi, niente elenchi, niente markdown, niente emoji. Ordine: cose importanti o in ritardo, poi appuntamenti con orari, ferie o permessi, pacchi, poi sport e giochi in una frase leggera. Cita i risultati delle partite con il punteggio. Non inventare nulla che non sia nei dati e non nominare campi vuoti. Se la giornata è libera dillo con leggerezza.`;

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
