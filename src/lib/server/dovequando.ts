import "server-only";
import { createHash } from "node:crypto";

/**
 * «Dove e quando»: foto storiche di eventi da Wikidata/Wikimedia Commons (gratis, licenze libere).
 * Ogni giorno 5 eventi scelti con un ordinamento stabile (hash di giorno + elemento),
 * così tutti vedono le stesse foto anche se l'elenco di Wikidata cambia un po'.
 */
const UA = "HubPersonale/1.0 (gioco del giorno; uso personale)";
export const ROUNDS = 5;
export const YEAR_MIN = 1900;
export const YEAR_MAX = 2015;

export interface Round {
  id: string; // Qxxx
  title: string;
  year: number;
  lat: number;
  lon: number;
  country: string;
  file: string; // nome del file su Commons
  wiki: string | null; // voce su it.wikipedia
}

const QUERY = `SELECT ?item ?itemLabel ?enLabel ?img ?coord ?date ?countryLabel ?article WHERE {
  ?item wdt:P585 ?date; wdt:P625 ?coord; wdt:P18 ?img; wikibase:sitelinks ?sl .
  FILTER(?sl >= 12)
  FILTER(YEAR(?date) >= ${YEAR_MIN} && YEAR(?date) <= ${YEAR_MAX})
  OPTIONAL { ?item wdt:P17 ?country . }
  OPTIONAL { ?item rdfs:label ?enLabel FILTER(LANG(?enLabel) = "en") }
  OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://it.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". }
} LIMIT 6000`;

interface Binding {
  [k: string]: { value: string } | undefined;
}

let memo: { at: number; pool: Round[] } | null = null;

/** Elenco di eventi possibili (con cache di 7 giorni). */
export async function pool(): Promise<Round[]> {
  if (memo && Date.now() - memo.at < 6 * 3600 * 1000) return memo.pool;
  const r = await fetch(`https://query.wikidata.org/sparql?${new URLSearchParams({ query: QUERY, format: "json" })}`, {
    headers: { "User-Agent": UA, Accept: "application/sparql-results+json" },
    signal: AbortSignal.timeout(55000),
    next: { revalidate: 7 * 86400 },
  });
  if (!r.ok) throw new Error(`Foto storiche non disponibili (${r.status})`);
  const d = (await r.json()) as { results: { bindings: Binding[] } };
  const seen = new Map<string, Round>();
  for (const b of d.results.bindings) {
    const id = b.item?.value.split("/").pop() ?? "";
    if (!id || seen.has(id)) continue;
    const file = decodeURIComponent((b.img?.value ?? "").split("/").pop() ?? "").replace(/_/g, " ");
    // solo fotografie: niente loghi, mappe, stemmi, disegni
    if (!/\.jpe?g$/i.test(file) || /(map|mappa|karte|carte|logo|stemma|coat of arms|flag|poster|manifesto|locandina|diagram|plan\b)/i.test(file)) continue;
    const m = b.coord?.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    const year = Number((b.date?.value ?? "").slice(0, 4));
    const title = b.itemLabel?.value ?? "";
    if (!m || !year || !title || /^Q\d+$/.test(title)) continue;
    const art = b.article?.value;
    seen.set(id, {
      id,
      title,
      year,
      lat: Number(m[2]),
      lon: Number(m[1]),
      country: b.countryLabel?.value && !/^Q\d+$/.test(b.countryLabel.value) ? b.countryLabel.value : "",
      file,
      wiki: art ? decodeURIComponent(art.split("/wiki/")[1] ?? "") : null,
    });
  }
  const list = [...seen.values()];
  if (list.length < ROUNDS * 3) throw new Error("Foto storiche non disponibili oggi");
  memo = { at: Date.now(), pool: list };
  return list;
}

const h = (s: string) => createHash("sha1").update(s).digest("hex");

/** I 5 eventi del giorno, distanti tra loro negli anni (non tutti dello stesso decennio). */
export async function roundsOfDay(day: string): Promise<Round[]> {
  const list = (await pool()).map((x) => ({ x, k: h(`dove:${day}:${x.id}`) })).sort((a, b) => a.k.localeCompare(b.k));
  const out: Round[] = [];
  for (const { x } of list) {
    if (out.some((o) => Math.floor(o.year / 10) === Math.floor(x.year / 10) || (Math.abs(o.lat - x.lat) < 2 && Math.abs(o.lon - x.lon) < 2))) continue;
    out.push(x);
    if (out.length === ROUNDS) break;
  }
  for (const { x } of list) if (out.length < ROUNDS && !out.includes(x)) out.push(x);
  return out;
}

/** Miniatura standard (1280 px) del file su Commons. */
export async function roundPhoto(day: string, n: number) {
  const r = (await roundsOfDay(day))[n];
  if (!r) throw new Error("Foto non trovata");
  const q = new URLSearchParams({ action: "query", titles: `File:${r.file}`, prop: "imageinfo", iiprop: "url", iiurlwidth: "1280", format: "json", formatversion: "2" });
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
