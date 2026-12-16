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
  sl?: number; // in quante Wikipedia c'è una voce: più sono, più l'evento è noto
  thumb?: string; // miniatura su upload.wikimedia.org (per l'analisi con l'IA)
  clue?: number; // voto agli indizi dato dall'IA (0-10)
  img?: string; // foto da un altro archivio (es. Library of Congress) invece che da Commons
  source?: string; // archivio da citare
  link?: string; // pagina della foto nell'archivio
  caption?: string; // didascalia mostrata dopo il tentativo
  years?: number[]; // tutte le date indicate su Wikidata (l'anno giusto si sceglie con la data dello scatto)
}

/**
 * Candidati: fotografie che su Wikidata sono elementi a sé (data dello scatto, luogo di creazione)
 * ed eventi (terremoti, alluvioni, manifestazioni, battaglie…) con data, luogo e immagine.
 * L'immagine poi viene verificata su Commons (vedi verifyPhotos): deve essere una foto scattata nell'anno giusto.
 * Esclusi incidenti aerei e navali: le loro coordinate non sono il luogo della foto.
 */
const EVENT_CLASSES = ["Q3839081", "Q8065", "Q7944", "Q8068", "Q1078765", "Q2223653", "Q175331", "Q273120", "Q124734", "Q178561", "Q188055", "Q168983", "Q7692360", "Q8072", "Q1190554", "Q3010205", "Q132241"];
export const DOVE_QUERY = `SELECT ?item ?it ?en ?img ?date ?coord ?lc ?l2c ?sl ?article WHERE {
  { ?item wdt:P31 wd:Q125191; wdt:P571 ?date . }
  UNION
  { VALUES ?cls { ${EVENT_CLASSES.map((c) => `wd:${c}`).join(" ")} } ?item wdt:P31 ?cls; wdt:P585 ?date . }
  ?item wdt:P18 ?img; wikibase:sitelinks ?sl .
  FILTER(YEAR(?date) >= ${YEAR_MIN})
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item wdt:P1071 ?loc . ?loc wdt:P625 ?lc }
  OPTIONAL { ?item wdt:P276 ?loc2 . ?loc2 wdt:P625 ?l2c }
  FILTER(BOUND(?coord) || BOUND(?lc) || BOUND(?l2c))
  OPTIONAL { ?item rdfs:label ?it FILTER(LANG(?it) = "it") }
  OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://it.wikipedia.org/> . }
} LIMIT 12000`;

export const doveQueryUrl = () => `https://query.wikidata.org/sparql?${new URLSearchParams({ query: DOVE_QUERY, format: "json" })}`;

type Binding = Record<string, { value: string } | undefined>;

/** Dai risultati di Wikidata all'elenco di manche possibili (solo fotografie). */
export function parseDove(bindings: Binding[]): DoveRound[] {
  const seen = new Map<string, DoveRound>();
  for (const b of bindings) {
    const id = b.item?.value.split("/").pop() ?? "";
    if (!id) continue;
    const y0 = Number((b.date?.value ?? "").slice(0, 4));
    const prev = seen.get(id);
    if (prev) {
      if (y0 && !prev.years!.includes(y0)) prev.years!.push(y0);
      continue;
    }
    const file = decodeURIComponent((b.img?.value ?? "").split("/").pop() ?? "").replace(/_/g, " ");
    if (!/\.(jpe?g|png|tiff?)$/i.test(file)) continue;
    const m = (b.lc ?? b.coord ?? b.l2c)?.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    const year = y0;
    // preferenza alle voci con titolo italiano (più note in Italia)
    const title = b.it?.value || b.en?.value || "";
    if (!m || !year || !title) continue;
    const art = b.article?.value;
    seen.set(id, { id, title, year, lat: Number(m[2]), lon: Number(m[1]), country: "", file, wiki: art ? decodeURIComponent(art.split("/wiki/")[1] ?? "") : null, famous: Number(b.sl?.value ?? 0) > 0, sl: Number(b.sl?.value ?? 0), years: [year] });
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

/**
 * Fascia di notorietà: eventi presenti in tante Wikipedia (fatti storici che quasi tutti conoscono) prima,
 * poi quelli abbastanza noti, poi gli altri. Dentro la fascia l'ordine cambia ogni giorno.
 */
export function fame(x: DoveRound): number {
  const sl = x.sl ?? (x.famous ? 1 : 0);
  return sl >= 15 ? 3 : sl >= 6 ? 2 : sl >= 1 ? 1 : 0;
}

/** Candidati del giorno in ordine stabile: prima i più noti (e con voce in italiano), poi gli altri. */
export function orderOfDay(pool: DoveRound[], day: string): DoveRound[] {
  return pool
    .map((x) => ({ x, k: fnv(`dove:${day}:${x.id}`) - fame(x) * 2 ** 33 - (x.wiki ? 2 ** 32 : 0) }))
    .sort((a, b) => a.k - b.k)
    .map((o) => o.x);
}

/** Sceglie 5 manche tra i candidati già verificati: anni in decenni diversi e luoghi lontani. */
export function pickDove(ok: DoveRound[]): DoveRound[] {
  const out: DoveRound[] = [];
  for (const x of ok) {
    if (out.some((o) => Math.floor(o.year / 10) === Math.floor(x.year / 10) || (Math.abs(o.lat - x.lat) < 3 && Math.abs(o.lon - x.lon) < 3))) continue;
    out.push(x);
    if (out.length === ROUNDS) break;
  }
  for (const x of ok) if (out.length < ROUNDS && !out.includes(x)) out.push(x);
  return out;
}

const NOT_PHOTO = /(paintings?|dipint|drawings?|disegn|illustrat|engravings?|incision|lithograph|litograf|posters?|manifest|maps?\b|mappe|cartograph|logos?\b|coats? of arms|stemm|flags? of|bandier|diagram|screenshots?|renderings?|artworks?|sculptures?|statues?|monuments?|memorials?|monumenti|lapid)/i;

/** Verifica su Commons: foto scattata nell'anno dell'evento (±1) e non un dipinto, una mappa o un monumento. */
export function photoMatches(year: number | number[], meta: { date?: string; categories?: string; desc?: string } | undefined): number | null {
  if (!meta) return null;
  const text = (s?: string) => (s ?? "").replace(/<[^>]+>/g, " ");
  if (NOT_PHOTO.test(text(meta.categories))) return null;
  const shot = [...text(meta.date).matchAll(/\b(1[89]\d\d|20\d\d)\b/g)].map((m) => Number(m[1]));
  if (!shot.length) return null;
  const first = Math.min(...shot);
  // l'anno dello scatto deve coincidere (±1) con una delle date di Wikidata; vale l'anno dello scatto
  const cands = Array.isArray(year) ? year : [year];
  return cands.some((y) => Math.abs(y - first) <= 1) && !shot.some((y) => y > first + 2) ? first : null;
}

/** Interroga Commons a gruppi e restituisce le 5 manche del giorno con foto verificate. */
export async function verifiedRounds(pool: DoveRound[], day: string, get: (url: string) => Promise<unknown>): Promise<DoveRound[]> {
  return pickDove(await verifiedCandidates(pool, day, get, ROUNDS + 3));
}

/** Candidati con foto verificata su Commons (almeno `want`, nell'ordine del giorno), con la miniatura per l'IA. */
export async function verifiedCandidates(pool: DoveRound[], day: string, get: (url: string) => Promise<unknown>, want: number): Promise<DoveRound[]> {
  const order = orderOfDay(pool, day);
  const ok: DoveRound[] = [];
  for (let i = 0; i < order.length && i < 600 && ok.length < want; i += 40) {
    const batch = order.slice(i, i + 40);
    const q = new URLSearchParams({
      action: "query",
      titles: batch.map((x) => `File:${x.file}`).join("|"),
      prop: "imageinfo",
      iiprop: "extmetadata|url",
      iiurlwidth: "800",
      iiextmetadatafilter: "DateTimeOriginal|Categories",
      format: "json",
      formatversion: "2",
      origin: "*",
    });
    const d = (await get(`https://commons.wikimedia.org/w/api.php?${q}`)) as {
      query?: { normalized?: { from: string; to: string }[]; pages?: { title: string; imageinfo?: { extmetadata?: Record<string, { value?: string }>; thumburl?: string }[] }[] };
    };
    const norm = new Map((d.query?.normalized ?? []).map((n) => [n.from, n.to]));
    const byTitle = new Map((d.query?.pages ?? []).map((p) => [p.title, p.imageinfo?.[0]]));
    for (const x of batch) {
      const t = `File:${x.file}`;
      const info = byTitle.get(norm.get(t) ?? t);
      const m = info?.extmetadata;
      const y = photoMatches(x.years ?? [x.year], m && { date: m.DateTimeOriginal?.value, categories: m.Categories?.value });
      if (y) ok.push({ ...x, year: y, ...(info?.thumburl ? { thumb: info.thumburl } : {}) });
    }
  }
  if (ok.length < ROUNDS) throw new Error("Poche foto verificate oggi");
  return ok;
}

/** Miniatura standard da 1280 px, caricata direttamente dal browser. */
export const commonsThumb = (file: string) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=1280`;
