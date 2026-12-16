import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { migrateWork } from "@/lib/work";
import { DEFAULT_STATE } from "@/lib/defaults";
import type { HubState } from "@/lib/types";

/**
 * Note dell'hub per il Comando Apple che le copia in Note (Apple non offre un accesso diretto a Note).
 * Copia in un senso solo. Ogni nota porta in fondo «hub:<id>:<versione>»: se la versione non c'è ancora in Note,
 * il Comando sposta la copia vecchia nella cartella «Hub personale (vecchie)» e crea quella aggiornata.
 * Risposta: [{ id, chiave, versione, testo }]
 */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || token.length < 32) return new Response("Non trovato", { status: 404 });

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("hub_export", { p_token: token });
  if (error || !data) return new Response("Non trovato", { status: 404 });
  const saved = (data as { state: Partial<HubState> }).state;
  const state = migrateWork({ ...DEFAULT_STATE, ...saved, work: { ...DEFAULT_STATE.work, ...saved.work } } as HubState);

  const list = state.work.notes
    .filter((n) => n.title.trim() || n.body.trim())
    .map((n) => {
      const title = n.title.trim() || "Senza titolo";
      const body = plain(n.body);
      const ver = createHash("sha1").update(`${title}\n${body}`).digest("hex").slice(0, 10);
      const chiave = `hub:${n.id}`;
      const versione = `${chiave}:${ver}`;
      return { id: n.id, chiave, versione, testo: `${title}\n\n${body}\n\n— dall'hub · ${versione}` };
    });
  return Response.json(list, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

/** Il markdown delle note dell'hub in testo semplice leggibile in Note. */
function plain(md: string): string {
  return md
    .replace(/^\s*[-*] \[[xX]\] /gm, "☑ ")
    .replace(/^\s*[-*] \[ \] /gm, "☐ ")
    .replace(/^\s*[-*] /gm, "• ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1 ($2)")
    .trim();
}
