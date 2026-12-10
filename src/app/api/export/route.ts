import { createClient } from "@supabase/supabase-js";
import { migrateWork } from "@/lib/work";
import { buildExport } from "@/lib/export";
import { DEFAULT_STATE } from "@/lib/defaults";
import { zip } from "@/lib/server/zip";
import type { HubState, ShopItem, ShopList } from "@/lib/types";

/**
 * Backup automatico per Comandi Apple (o qualsiasi programma): con il token segreto personale
 * restituisce uno ZIP con Calendario, Attività, Note, Lista della spesa, Pagine e il backup completo.
 * ?f=json restituisce solo il backup completo.
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const token = sp.get("t") ?? "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || token.length < 32) return new Response("Non trovato", { status: 404 });

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("hub_export", { p_token: token });
  if (error || !data) return new Response("Non trovato", { status: 404 });

  const d = data as { state: Partial<HubState>; lists: ShopList[]; items: ShopItem[] };
  const saved = d.state;
  const state = migrateWork({
    ...DEFAULT_STATE,
    ...saved,
    settings: { ...DEFAULT_STATE.settings, ...saved.settings },
    budget: { ...DEFAULT_STATE.budget, ...saved.budget },
    notifications: { ...DEFAULT_STATE.notifications, ...saved.notifications },
    portfolios: { ...DEFAULT_STATE.portfolios, ...saved.portfolios },
    work: { ...DEFAULT_STATE.work, ...saved.work },
    job: { ...DEFAULT_STATE.job, ...saved.job },
    pages: { ...DEFAULT_STATE.pages, ...saved.pages },
    reminders: saved.reminders ?? [],
  } as HubState);
  // il token non finisce nei file
  state.settings = { ...state.settings, exportToken: undefined };
  const files = buildExport(state, { lists: d.lists ?? [], items: d.items ?? [] });
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

  if (sp.get("f") === "json") {
    const json = files.find((f) => f.name.endsWith(".json"))!;
    return new Response(json.content, { headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="hub-backup.json"' } });
  }
  const body = zip(files);
  return new Response(new Uint8Array(body), {
    headers: { ...headers, "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="Hub personale.zip"' },
  });
}
