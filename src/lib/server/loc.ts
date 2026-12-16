import "server-only";
import type { DoveRound } from "@/lib/games/dove";

/**
 * Library of Congress (loc.gov): archivio fotografico pubblico e gratuito, senza chiave.
 * Molte foto della Prints & Photographs Division sono libere da diritti (le stesse fonti d'archivio
 * che usano i giochi di questo tipo). Limite: 20 richieste al minuto, quindi poche ricerche al giorno.
 * Il luogo arriva come nomi (città, stato) e lo trasformiamo in coordinate con Photon (OpenStreetMap).
 */
const UA = "HubPersonale/1.0 (gioco del giorno; uso personale)";

const THEMES = ["street", "square", "market", "harbor", "railroad station", "bridge", "parade", "crowd", "bazaar", "tram", "flood", "ruins", "boulevard", "canal", "port", "fair"];
const PLACES = [
  "paris", "london", "rome", "berlin", "vienna", "istanbul", "cairo", "jerusalem", "tokyo", "shanghai", "peking", "moscow", "new york", "chicago",
  "mexico", "havana", "rio de janeiro", "buenos aires", "bombay", "calcutta", "venice", "naples", "athens", "madrid", "lisbon", "amsterdam",
  "warsaw", "prague", "budapest", "san francisco", "washington", "new orleans", "manila", "honolulu", "damascus", "baghdad", "algiers", "petrograd",
  "constantinople", "reims", "verdun", "belgium", "switzerland", "norway", "japan", "china", "india", "egypt", "palestine", "russia", "italy", "france",
];

function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

interface LocResult {
  id?: string;
  title?: string;
  date?: string;
  location?: string[];
  partof?: string[];
  description?: string[];
  image_url?: string[];
  access_restricted?: boolean;
}

/** Immagine grande (circa 1000-1600 px) tra quelle offerte dal servizio IIIF. */
function bestImage(urls: string[] = []): string | null {
  const jpg = urls.filter((u) => /tile\.loc\.gov/.test(u) && /\.jpg/.test(u));
  const sized = jpg.map((u) => ({ u: u.split("#")[0], w: Number(u.match(/#h=\d+&w=(\d+)/)?.[1] ?? 0) }));
  const ok = sized.filter((x) => x.w >= 700 && x.w <= 2400).sort((a, b) => a.w - b.w)[0] ?? sized.sort((a, b) => b.w - a.w)[0];
  return ok?.u ?? null;
}

export interface LocCandidate extends DoveRound {
  where: string[]; // nomi del luogo da trasformare in coordinate
}

/** Candidati del giorno dalla Library of Congress (3 ricerche, scelte in modo stabile dal giorno). */
export async function locCandidates(day: string): Promise<LocCandidate[]> {
  const h = fnv(`loc:${day}`);
  const queries = [
    `${THEMES[h % THEMES.length]} ${PLACES[(h >>> 8) % PLACES.length]}`,
    `${THEMES[(h >>> 4) % THEMES.length]} ${PLACES[(h >>> 16) % PLACES.length]}`,
    `${THEMES[(h >>> 12) % THEMES.length]} ${PLACES[(h >>> 20) % PLACES.length]}`,
    `${THEMES[(h >>> 2) % THEMES.length]} ${PLACES[(h >>> 24) % PLACES.length]}`,
    `${THEMES[(h >>> 6) % THEMES.length]} ${PLACES[(h >>> 11) % PLACES.length]}`,
  ];
  const out: LocCandidate[] = [];
  const seen = new Set<string>();
  for (const q of queries) {
    let taken = 0;
    const u = `https://www.loc.gov/photos/?${new URLSearchParams({ fo: "json", c: "100", q, fa: "online-format:image|partof:prints and photographs division", dates: "1880/2015" })}`;
    let rs: LocResult[] = [];
    try {
      const r = await fetch(u, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(20000), cache: "no-store" });
      if (!r.ok) continue;
      rs = ((await r.json()) as { results?: LocResult[] }).results ?? [];
    } catch {
      continue;
    }
    for (const x of rs) {
      const year = Number((x.date ?? "").match(/^(\d{4})/)?.[1] ?? 0);
      const img = bestImage(x.image_url);
      const where = (x.location ?? []).filter((l) => !/^(extinct city|asia|europe|africa|central)$/i.test(l));
      // solo fotografie della Prints & Photographs (non pagine di libri), niente stereoscopie doppie e album
      const phys = (x.description ?? []).join(" ");
      if (!img || !/\/service\/pnp\//.test(img) || /\/stereo\//.test(img) || /\b(album|stereograph|postcard format|photomechanical)\b/i.test(phys)) continue;
      if (!x.id || seen.has(x.id) || x.access_restricted || year < 1880 || year > 2015 || where.length < 2 || !x.title) continue;
      // niente ritratti in studio, disegni, mappe, manifesti
      const text = `${x.title} ${(x.description ?? []).join(" ")}`;
      if (/(portrait|drawing|map of|poster|cartoon|painting|lithograph|engraving|illustration|sketch)/i.test(text)) continue;
      if (taken >= 4) break; // poche per ricerca: più varietà di luoghi ed epoche
      taken++;
      seen.add(x.id);
      const id = x.id.replace(/\/$/, "").split("/").pop()!;
      out.push({
        id: `loc:${id}`,
        title: x.title.replace(/^\[|\]$/g, "").trim(),
        year,
        lat: 0,
        lon: 0,
        country: "",
        file: "",
        img,
        thumb: img,
        wiki: null,
        source: "Library of Congress",
        link: x.id,
        caption: (x.description ?? []).find((d) => d.length > 30 && !/^\d+ (photograph|negative|print|transparenc|slide)|^Credit line|^Title (devised|from)/i.test(d))?.slice(0, 400),
        where,
      });
    }
    await new Promise((ok) => setTimeout(ok, 1500)); // gentili con il limite di 20 al minuto
  }
  // ordine stabile del giorno
  return out.sort((a, b) => fnv(`${day}:${a.id}`) - fnv(`${day}:${b.id}`));
}

/** Coordinate dai nomi del luogo (Photon, gratuito). Prova dal più specifico al più generico. */
export async function geocode(where: string[]): Promise<{ lat: number; lon: number; country: string } | null> {
  const tries = [where.slice(0, 3).join(", "), where.slice(0, 2).join(", "), ...where];
  for (const q of tries) {
    try {
      const r = await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({ q, limit: "1" })}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const d = (await r.json()) as { features?: { geometry: { coordinates: [number, number] }; properties: { country?: string } }[] };
      const f = d.features?.[0];
      if (f) return { lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], country: f.properties.country ?? "" };
    } catch {
      /* si prova il prossimo */
    }
  }
  return null;
}
