import "server-only";
import { doveQueryUrl, fame, parseDove, ROUNDS, verifiedCandidates, type DoveRound } from "@/lib/games/dove";
import { aiAvailable, scoreClues } from "./ai";
import { geocode, locCandidates, type LocCandidate } from "./loc";
import { userClient, type AuthUser } from "./auth";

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

const commonsGet = async (url: string) => {
  const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Commons non risponde (${r.status})`);
  return r.json();
};

/** A turno: una foto d'archivio (Library of Congress), una di un evento noto (Wikidata). */
function interleave<A, B>(a: A[], b: B[]): (A | B)[] {
  const out: (A | B)[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

async function mapLimit<T, R>(list: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (i < list.length) {
        const k = i++;
        out[k] = await fn(list[k]);
      }
    }),
  );
  return out;
}

const far = (a: DoveRound, b: DoveRound) => Math.floor(a.year / 10) !== Math.floor(b.year / 10) && !(Math.abs(a.lat - b.lat) < 3 && Math.abs(a.lon - b.lon) < 3);

/**
 * Le 5 foto del giorno: archivio della Library of Congress (scene di strada, porti, mercati… con indizi d'epoca)
 * più eventi storici noti da Wikidata (presenti in molte Wikipedia). Se c'è l'IA (Groq), guarda ogni foto e
 * dà un voto agli indizi: si tengono le migliori, scartando ritratti, primi piani e foto che rivelano la risposta.
 */
async function buildDay(day: string): Promise<DoveRound[]> {
  const [wikiR, locR] = await Promise.allSettled([pool().then((p) => verifiedCandidates(p, day, commonsGet, 8)), locCandidates(day)]);
  const wiki = wikiR.status === "fulfilled" ? wikiR.value.slice(0, 8) : [];
  const loc = locR.status === "fulfilled" ? locR.value.slice(0, 10) : [];
  let cands: (DoveRound | LocCandidate)[] = interleave(loc, wiki);
  if (cands.length < ROUNDS) throw new Error("Foto storiche non disponibili oggi");

  if (aiAvailable()) {
    const scores = await mapLimit(cands, 6, (c) => (c.thumb ? scoreClues(c.thumb, `${c.title}${c.caption ? ` — ${c.caption}` : ""}`).catch(() => null) : Promise.resolve(null)));
    const scored = cands
      .map((c, i) => ({ c, s: scores[i] }))
      .filter(({ s }) => !s || (!s.rivela && s.voto >= 5))
      .map(({ c, s }) => ({ c: { ...c, ...(s ? { clue: s.voto } : {}), ...(s?.titolo && "where" in c ? { caption: c.caption ?? c.title, title: s.titolo } : {}) }, k: (s?.voto ?? 5) + fame(c) * 0.5 }));
    // se l'IA non ha risposto quasi mai, si resta con l'ordine di partenza
    if (scored.filter((x) => x.c.clue != null).length >= ROUNDS) cands = scored.sort((a, b) => b.k - a.k).map((x) => x.c);
  }

  const out: DoveRound[] = [];
  const later: DoveRound[] = [];
  let geocoded = 0;
  for (const c of cands) {
    if (out.length === ROUNDS) break;
    let r: DoveRound = c;
    if ("where" in c) {
      if (geocoded++ > 14) continue;
      const g = await geocode(c.where);
      if (!g) continue;
      const { where: _w, ...rest } = c;
      void _w;
      r = { ...rest, lat: g.lat, lon: g.lon, country: g.country };
    }
    if (out.every((o) => far(o, r))) out.push(r);
    else later.push(r);
  }
  // se mancano foto: prima quelle di luoghi non ancora usati, poi le altre
  const placeKey = (r: DoveRound) => `${Math.round(r.lat)}:${Math.round(r.lon)}`;
  for (const r of later) if (out.length < ROUNDS && !out.some((o) => placeKey(o) === placeKey(r))) out.push(r);
  for (const r of later) if (out.length < ROUNDS && !out.includes(r)) out.push(r);
  if (out.length < ROUNDS) throw new Error("Poche foto verificate oggi");
  // la miniatura per l'IA non serve al browser
  return out.map(({ thumb: _t, ...r }) => (void _t, r));
}

const byDay = new Map<string, DoveRound[]>();

/** Foto del giorno: salvate sul database la prima volta, così sono le stesse per tutti gli utenti dell'hub. */
export async function roundsOfDay(day: string, u: AuthUser | null = null): Promise<DoveRound[]> {
  const hit = byDay.get(day);
  if (hit) return hit;
  const db = u ? userClient(u) : null;
  if (db) {
    const { data } = await db.from("game_days").select("data").eq("game", "dove").eq("day", day).maybeSingle();
    const saved = (data as { data?: { rounds?: DoveRound[] } } | null)?.data?.rounds;
    if (saved?.length === ROUNDS) {
      byDay.set(day, saved);
      return saved;
    }
  }
  let rounds = await buildDay(day);
  if (db) {
    const { error } = await db.from("game_days").insert({ game: "dove", day, data: { rounds } });
    if (error) {
      // un altro utente le ha appena salvate: valgono le sue
      const { data } = await db.from("game_days").select("data").eq("game", "dove").eq("day", day).maybeSingle();
      const saved = (data as { data?: { rounds?: DoveRound[] } } | null)?.data?.rounds;
      if (saved?.length === ROUNDS) rounds = saved;
    }
  }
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
