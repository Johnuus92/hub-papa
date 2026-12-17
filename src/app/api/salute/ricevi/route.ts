import { createClient } from "@supabase/supabase-js";
import { parseAppleLines, type IngestReport, type IngestRow } from "@/lib/health";

export const maxDuration = 30;

/**
 * Riceve i dati dai telefoni, con il codice personale (intestazione «X-Hub-Codice»):
 *  • iPhone, dal Comando Rapido: testo con una riga per campione «Tipo|Inizio|Fine|Valore|Unità»;
 *  • Android, dall'app Hub Salute: JSON { rows: [{ metric, day, value, k?, at?, meta? }] }.
 */
export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return Response.json({ error: "Database non configurato" }, { status: 503 });
  const q = new URL(req.url).searchParams;
  const code = (req.headers.get("x-hub-codice") ?? q.get("codice") ?? "").trim();
  if (code.length < 16) return Response.json({ error: "Manca il codice personale: copialo dalla pagina Salute dell'hub" }, { status: 401 });
  const body = await req.text();
  if (body.length > 3_000_000) return Response.json({ error: "Troppi dati in una volta" }, { status: 413 });

  let source: "apple" | "android" = "apple";
  let rows: IngestRow[] = [];
  let report: IngestReport | Record<string, unknown>;
  const tz = q.get("tz") || "Europe/Rome";
  if ((req.headers.get("content-type") ?? "").includes("json") && body.trim().startsWith("{")) {
    try {
      const j = JSON.parse(body) as { rows?: IngestRow[]; device?: string; lines?: string };
      if (typeof j.lines === "string") ({ rows, report } = parseAppleLines(j.lines, tz));
      else {
        source = "android";
        rows = (j.rows ?? []).filter((r) => r && typeof r.metric === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && Number.isFinite(r.value));
        report = { lines: j.rows?.length ?? 0, rows: rows.length, device: String(j.device ?? "").slice(0, 80) };
      }
    } catch {
      return Response.json({ error: "Dati non leggibili" }, { status: 400 });
    }
  } else ({ rows, report } = parseAppleLines(body, tz));

  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("health_ingest", { p_code: code, p_source: source, p_rows: rows.slice(0, 3000), p_report: report });
  if (error) return Response.json({ error: error.message.includes("Codice") ? "Codice non valido: copialo di nuovo dalla pagina Salute dell'hub" : error.message }, { status: error.message.includes("Codice") ? 401 : 400 });
  const unknown = "unknown" in report && Array.isArray(report.unknown) && report.unknown.length ? ` Tipi non riconosciuti: ${report.unknown.join(", ")}.` : "";
  const odd = "outOfRange" in report && Array.isArray(report.outOfRange) && report.outOfRange.length ? ` Valori impossibili scartati (togli «Group By» in questi blocchi): ${report.outOfRange.join(", ")}.` : "";
  // il Comando Rapido mostra questa frase come notifica
  return new Response(`Hub: ${data ?? 0} valori di salute aggiornati.${unknown}${odd}`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
