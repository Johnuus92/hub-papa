import { aiAvailable, chat } from "@/lib/server/ai";
import { requireUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";
import { sanitizePage } from "@/lib/pages";

const SYSTEM = `Progetti pagine per un hub personale italiano, in stile Notion. L'utente descrive cosa vuole tenere in ordine.
Rispondi SOLO con un oggetto JSON, senza testo prima o dopo, con questa forma:
{"title": "...", "icon": "un solo emoji", "blocks": [ ... ]}
Blocchi ammessi:
{"kind":"titolo","text":"..."} · {"kind":"testo","text":"..."} · {"kind":"lista","items":["...","..."]} · {"kind":"link","url":"https://...","label":"..."}
{"kind":"tabella","columns":[{"name":"...","type":"testo|numero|euro|data|si-no|scelta","options":["..."]}],"rows":[["valore", ...]]}
Regole: tutto in italiano; massimo 6 blocchi e 8 colonne per tabella; usa i tipi giusti (euro per importi, data per date, si-no per spunte, scelta con options per stati); le righe di esempio solo se l'utente fornisce dati, altrimenti rows vuoto; niente link inventati.`;

export async function POST(req: Request) {
  try {
    await requireUser(req);
    if (!aiAvailable()) return Response.json({ available: false });
    const { request } = (await req.json()) as { request?: unknown };
    const ask = typeof request === "string" ? request.trim().slice(0, 1500) : "";
    if (!ask) return Response.json({ error: "Descrivi la pagina che vuoi" }, { status: 400 });
    const out = await chat(SYSTEM, ask, 1500);
    const json = out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1);
    let page = null;
    try {
      page = sanitizePage(JSON.parse(json));
    } catch {
      page = null;
    }
    if (!page) return Response.json({ available: true, error: "L'IA non ha prodotto una pagina valida, riprova con altre parole." }, { status: 502 });
    return Response.json({ available: true, page });
  } catch (e) {
    return fail(e, 502);
  }
}
