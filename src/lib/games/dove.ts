/**
 * «Dove e quando»: logica comune a server e browser.
 * Eventi con data, coordinate e foto da Wikidata; ogni giorno 5 scelti con un hash stabile (giorno + elemento),
 * così server e browser, anche con elenchi leggermente diversi, scelgono le stesse foto.
 */
export const ROUNDS = 5;
export const YEAR_MIN = 1900;
export const YEAR_MAX = 2015;

export interface DoveRound {
  id: string; // Qxxx
  title: string;
  year: number;
  lat: number;
  lon: number;
  country: string;
  file: string; // file su Wikimedia Commons
  wiki: string | null; // voce su it.wikipedia
}

/**
 * Query leggera: solo alcune classi di eventi (con P31 diretto e VALUES, molto più veloce di P279*),
 * niente servizio etichette.
 */
const CLASSES = [
  "Q178561", // battaglia
  "Q3839081", // disastro
  "Q8065", // disastro naturale
  "Q7944", // terremoto
  "Q8068", // alluvione
  "Q744913", // incidente aereo
  "Q1078765", // incidente ferroviario
  "Q11822042", // naufragio
  "Q2223653", // attentato terroristico
  "Q175331", // manifestazione
  "Q273120", // protesta
  "Q124734", // rivolta
  "Q1361229", // conquista
  "Q645883", // operazione militare
  "Q2001676", // offensiva
  "Q188055", // assedio
  "Q1656682", // evento
  "Q132241", // festival
  "Q18608583", // edizione di evento sportivo ricorrente
  "Q27020041", // stagione/evento sportivo
  "Q3010205", // celebrazione
  "Q15275719", // evento ricorrente
  "Q168983", // incendio
  "Q7692360", // eruzione
  "Q8072", // ciclone tropicale
  "Q1190554", // avvenimento
];
export const DOVE_QUERY = `SELECT ?item ?it ?en ?img ?coord ?date ?article WHERE {
  VALUES ?cls { ${CLASSES.map((c) => `wd:${c}`).join(" ")} }
  ?item wdt:P31 ?cls; wdt:P585 ?date; wdt:P625 ?coord; wdt:P18 ?img .
  FILTER(YEAR(?date) >= ${YEAR_MIN} && YEAR(?date) <= ${YEAR_MAX})
  OPTIONAL { ?item rdfs:label ?it FILTER(LANG(?it) = "it") }
  OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://it.wikipedia.org/> . }
} LIMIT 20000`;

export const doveQueryUrl = () => `https://query.wikidata.org/sparql?${new URLSearchParams({ query: DOVE_QUERY, format: "json" })}`;

type Binding = Record<string, { value: string } | undefined>;

/** Dai risultati di Wikidata all'elenco di manche possibili (solo fotografie). */
export function parseDove(bindings: Binding[]): DoveRound[] {
  const seen = new Map<string, DoveRound>();
  for (const b of bindings) {
    const id = b.item?.value.split("/").pop() ?? "";
    if (!id || seen.has(id)) continue;
    const file = decodeURIComponent((b.img?.value ?? "").split("/").pop() ?? "").replace(/_/g, " ");
    if (!/\.jpe?g$/i.test(file) || /(map|mappa|karte|carte|logo|stemma|coat of arms|flag|poster|manifesto|locandina|diagram|plan\b|painting|dipinto|gemälde)/i.test(file)) continue;
    const m = b.coord?.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    const year = Number((b.date?.value ?? "").slice(0, 4));
    // preferenza alle voci con titolo italiano (più note in Italia)
    const title = b.it?.value || b.en?.value || "";
    if (!m || !year || !title) continue;
    const art = b.article?.value;
    seen.set(id, { id, title, year, lat: Number(m[2]), lon: Number(m[1]), country: "", file, wiki: art ? decodeURIComponent(art.split("/wiki/")[1] ?? "") : null });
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

/** Le 5 manche del giorno: anni in decenni diversi e luoghi lontani; prima le voci con pagina italiana. */
export function pickDove(pool: DoveRound[], day: string): DoveRound[] {
  const sorted = pool.map((x) => ({ x, k: fnv(`dove:${day}:${x.id}`) - (x.wiki ? 2 ** 31 : 0) })).sort((a, b) => a.k - b.k);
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
