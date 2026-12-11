/**
 * «Dove e quando»: logica comune a server e browser.
 * Eventi con data, coordinate e foto da Wikidata; ogni giorno 5 scelti con un hash stabile (giorno + elemento),
 * così server e browser, anche con elenchi leggermente diversi, scelgono le stesse foto.
 */
export const ROUNDS = 5;
export const YEAR_MIN = 1900;

export interface DoveRound {
  id: string; // Qxxx
  title: string;
  year: number;
  lat: number;
  lon: number;
  country: string;
  file: string; // file su Wikimedia Commons
  wiki: string | null; // voce su it.wikipedia
  famous?: boolean; // ha almeno una voce su Wikipedia
}

/**
 * Fotografie storiche che su Wikidata sono elementi a sé (es. famose foto di cronaca):
 * l'immagine è la foto stessa, la data è quella dello scatto e il luogo è dove è stata scattata
 * (coordinate proprie, oppure del luogo di creazione o del luogo raffigurato).
 * Così niente dipinti, niente foto moderne del posto, niente coordinate in mezzo al mare.
 */
export const DOVE_QUERY = `SELECT ?item ?it ?en ?img ?date ?coord ?lc ?l2c ?sl ?article WHERE {
  ?item wdt:P31 wd:Q125191; wdt:P18 ?img; wdt:P571 ?date; wikibase:sitelinks ?sl .
  FILTER(YEAR(?date) >= ${YEAR_MIN})
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item wdt:P1071 ?loc . ?loc wdt:P625 ?lc }
  OPTIONAL { ?item wdt:P276 ?loc2 . ?loc2 wdt:P625 ?l2c }
  FILTER(BOUND(?coord) || BOUND(?lc) || BOUND(?l2c))
  OPTIONAL { ?item rdfs:label ?it FILTER(LANG(?it) = "it") }
  OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://it.wikipedia.org/> . }
} LIMIT 8000`;

export const doveQueryUrl = () => `https://query.wikidata.org/sparql?${new URLSearchParams({ query: DOVE_QUERY, format: "json" })}`;

type Binding = Record<string, { value: string } | undefined>;

/** Dai risultati di Wikidata all'elenco di manche possibili (solo fotografie). */
export function parseDove(bindings: Binding[]): DoveRound[] {
  const seen = new Map<string, DoveRound>();
  for (const b of bindings) {
    const id = b.item?.value.split("/").pop() ?? "";
    if (!id || seen.has(id)) continue;
    const file = decodeURIComponent((b.img?.value ?? "").split("/").pop() ?? "").replace(/_/g, " ");
    if (!/\.(jpe?g|png|tiff?)$/i.test(file)) continue;
    const m = (b.coord ?? b.lc ?? b.l2c)?.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    const year = Number((b.date?.value ?? "").slice(0, 4));
    // preferenza alle voci con titolo italiano (più note in Italia)
    const title = b.it?.value || b.en?.value || "";
    if (!m || !year || !title) continue;
    const art = b.article?.value;
    seen.set(id, { id, title, year, lat: Number(m[2]), lon: Number(m[1]), country: "", file, wiki: art ? decodeURIComponent(art.split("/wiki/")[1] ?? "") : null, famous: Number(b.sl?.value ?? 0) > 0 });
  }
  return [...seen.values()];
}

/** Hash FNV-1a a 32 bit, uguale nel browser e sul server. */
function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Le 5 manche del giorno: anni in decenni diversi e luoghi lontani; prima le foto famose (con voce su Wikipedia). */
export function pickDove(pool: DoveRound[], day: string): DoveRound[] {
  const sorted = pool.map((x) => ({ x, k: fnv(`dove:${day}:${x.id}`) - (x.famous ? 2 ** 32 : 0) - (x.wiki ? 2 ** 31 : 0) })).sort((a, b) => a.k - b.k);
  const out: DoveRound[] = [];
  for (const { x } of sorted) {
    if (out.some((o) => Math.floor(o.year / 10) === Math.floor(x.year / 10) || (Math.abs(o.lat - x.lat) < 3 && Math.abs(o.lon - x.lon) < 3))) continue;
    out.push(x);
    if (out.length === ROUNDS) break;
  }
  for (const { x } of sorted) if (out.length < ROUNDS && !out.includes(x)) out.push(x);
  return out;
}

/** Miniatura standard da 1280 px, caricata direttamente dal browser. */
export const commonsThumb = (file: string) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=1280`;
