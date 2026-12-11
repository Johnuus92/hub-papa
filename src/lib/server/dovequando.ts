import "server-only";
import { doveQueryUrl, parseDove, ROUNDS, verifiedRounds, type DoveRound } from "@/lib/games/dove";

const UA = "HubPersonale/1.0 (gioco del giorno; uso personale)";
let memo: { at: number; pool: DoveRound[] } | null = null;

/** Elenco di eventi possibili da Wikidata (in memoria per 12 ore). */
export async function pool(): Promise<DoveRound[]> {
  if (memo && Date.now() - memo.at < 12 * 3600 * 1000) return memo.pool;
  const r = await fetch(doveQueryUrl(), { headers: { "User-Agent": UA, Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(40000), cache: "no-store" });
  if (!r.ok) throw new Error(`Foto storiche non disponibili (${r.status})`);
  const d = (await r.json()) as { results: { bindings: Record<string, { value: string } | undefined>[] } };
  const list = parseDove(d.results.bindings);
  if (list.length < ROUNDS * 3) throw new Error("Foto storiche non disponibili oggi");
  memo = { at: Date.now(), pool: list };
  return list;
}

const byDay = new Map<string, DoveRound[]>();
export async function roundsOfDay(day: string) {
  const hit = byDay.get(day);
  if (hit) return hit;
  const rounds = await verifiedRounds(await pool(), day, async (url) => {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`Commons non risponde (${r.status})`);
    return r.json();
  });
  byDay.set(day, rounds);
  if (byDay.size > 5) byDay.delete(byDay.keys().next().value!);
  return rounds;
}

/** Miniatura standard (1280 px) di un file di Commons, per quando il browser non riesce a caricarla da solo. */
export async function commonsPhoto(file: string) {
  if (!/\.(jpe?g|png|tiff?)$/i.test(file) || file.length > 300) throw new Error("File non ammesso");
  const q = new URLSearchParams({ action: "query", titles: `File:${file}`, prop: "imageinfo", iiprop: "url", iiurlwidth: "1280", format: "json", formatversion: "2" });
  const info = await fetch(`https://commons.wikimedia.org/w/api.php?${q}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) });
  if (!info.ok) throw new Error("Foto non disponibile");
  const j = (await info.json()) as { query?: { pages?: { imageinfo?: { thumburl?: string; url?: string }[] }[] } };
  const src = j.query?.pages?.[0]?.imageinfo?.[0]?.thumburl ?? j.query?.pages?.[0]?.imageinfo?.[0]?.url;
  if (!src || new URL(src).hostname !== "upload.wikimedia.org") throw new Error("Foto non disponibile");
  const img = await fetch(src, { headers: { "User-Agent": UA, Accept: "image/*" }, signal: AbortSignal.timeout(15000) });
  if (!img.ok) throw new Error("Foto non disponibile");
  const buf = await img.arrayBuffer();
  if (buf.byteLength > 8 * 1024 * 1024) throw new Error("Foto troppo grande");
  return { buf, type: img.headers.get("content-type") ?? "image/jpeg" };
}
