import { aiAvailable, chat } from "@/lib/server/ai";
import { requireUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";

export async function GET() {
  return Response.json({ available: aiAvailable() });
}

const SYSTEM = `Sei l'assistente personale di un hub domestico italiano. Ricevi in JSON la giornata dell'utente raccolta da tutto l'hub: lavoro (giornata: ferie, permessi, smart working, trasferta; turni con orari), festività, appuntamenti del calendario, attività e abitudini, cose rimaste indietro, pacchi in arrivo, partite delle sue squadre preferite di ieri e di oggi (con risultato, esito e canale TV) il lunedì, la classifica dei giochi della settimana scorsa, "per_te" (frasi già scelte in base a ciò che l'utente usa di più nell'hub: mercati, spesa, giochi, budget) e "sezioni_che_usa_di_piu" (le parti dell'hub che frequenta: usale per capire cosa gli sta a cuore e cosa mettere in risalto).
Scrivi un breve riassunto della giornata in italiano, cordiale, naturale e scorrevole, rivolto all'utente con il "tu", come lo direbbe una persona.
Esempio di tono: "Oggi hai una giornata di smart working, con due turni di lavoro dalle 9:00 alle 13:00 e dalle 14:00 alle 18:00. Nel tardo pomeriggio potrai dedicarti alla lettura. Ieri sera i Chicago Bears hanno vinto 24-17 contro i Miami Dolphins. Alle 20:45 potrai seguire Juventus-Monza su DAZN. La scorsa settimana hai vinto la classifica dei giochi con 31 punti. Buona giornata!"
Regole: da 3 a 7 frasi, niente elenchi, niente markdown, niente emoji. Ordine: lavoro e festività, cose importanti o in ritardo, appuntamenti con orari (ore senza lo zero iniziale, es. 9:00), cose da fare senza orario collocate in un momento libero, pacchi, risultati delle partite di ieri e di oggi con il punteggio (sono già concluse: usa il passato), partite di oggi con orario e canale, le cose di "per_te", giochi. Se un argomento manca nei dati (per esempio nessuna squadra preferita o nessun pacco), non parlarne affatto: niente frasi del tipo "non hai partite". Chiudi con "Buona giornata!" (o "Buona serata!" se ora_attuale è dalle 18 in poi). Non inventare nulla che non sia nei dati e non nominare campi vuoti.`;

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
