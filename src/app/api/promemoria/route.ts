import { createClient } from "@supabase/supabase-js";
import { migrateWork } from "@/lib/work";
import { taskNotes, syncable } from "@/lib/gtasks";
import { DEFAULT_STATE } from "@/lib/defaults";
import type { HubState } from "@/lib/types";

/**
 * Attività da fare per il Comando Apple che le copia in Promemoria (Apple non offre un accesso diretto a Promemoria).
 * Con il token segreto personale (lo stesso del backup automatico) restituisce un elenco JSON semplice:
 * [{ id, chiave, titolo, note, scadenza? }]. Il Comando cerca «hub:<id>» nelle note per non creare doppioni.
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

  const list = state.work.tasks
    .filter((t) => syncable(t) && t.status !== "fatta")
    .map((t) => {
      const notes = [taskNotes(t), `hub:${t.id}`].filter(Boolean).join("\n");
      // scadenza con l'ora italiana (per il campo «Data» del promemoria); senza ora: alle 9
      const when = t.due ? `${t.due}T${t.time || "09:00"}:00${romeOffset(t.due)}` : "";
      // senza data la chiave «scadenza» manca del tutto: nel Comando «Se … ha un valore» funziona così
      return { id: t.id, chiave: `hub:${t.id}`, titolo: t.title, note: notes, ...(when ? { scadenza: when } : {}) };
    });
  return Response.json(list, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

/** +01:00 d'inverno, +02:00 d'estate (ora legale: dall'ultima domenica di marzo all'ultima di ottobre). */
function romeOffset(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const y = d.getUTCFullYear();
  const lastSun = (m: number) => {
    const x = new Date(Date.UTC(y, m + 1, 0));
    x.setUTCDate(x.getUTCDate() - x.getUTCDay());
    return x;
  };
  return d >= lastSun(2) && d < lastSun(9) ? "+02:00" : "+01:00";
}
