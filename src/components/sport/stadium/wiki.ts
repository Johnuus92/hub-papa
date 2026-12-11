/**
 * Scheda di uno stadio da Wikidata e Wikipedia (gratis, senza chiave, chiamate dal browser).
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON esterno */

export interface VenueWiki {
  qid: string;
  label: string;
  description?: string;
  capacity?: number;
  lat?: number;
  lon?: number;
  image?: string;
  opened?: string;
  architect?: string[];
  tenants?: string[];
  place?: string;
  extract?: string;
  wikiUrl?: string;
}

const WD = "https://www.wikidata.org/w/api.php";
// stadio, stadio di calcio, arena, impianto sportivo, palazzetto, stadio di football americano, stadio coperto…
const VENUE_TYPES = new Set(["Q483110", "Q1154710", "Q641226", "Q1076486", "Q1153571", "Q19842071", "Q2416723", "Q15911738", "Q17350442", "Q2085381", "Q18674739", "Q1640069"]);

async function wd(params: Record<string, string>) {
  const u = new URL(WD);
  for (const [k, v] of Object.entries({ format: "json", origin: "*", ...params })) u.searchParams.set(k, v);
  const r = await fetch(u, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error("Wikidata non risponde");
  return r.json();
}

const claim = (e: any, p: string) => ((e?.claims?.[p] ?? []) as any[]).map((c) => c.mainsnak?.datavalue?.value).filter((v) => v !== undefined);
const label = (e: any) => e?.labels?.it?.value ?? e?.labels?.en?.value;

export function commonsUrl(file: string, width = 1280) {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=${width}`;
}

export async function venueWiki(name: string, city?: string): Promise<VenueWiki | null> {
  const queries = [name, city ? `${name} ${city.split(",")[0]}` : ""].filter(Boolean);
  let ids: string[] = [];
  for (const q of queries) {
    const s = await wd({ action: "wbsearchentities", search: q, language: "it", uselang: "it", type: "item", limit: "8" });
    ids = [...ids, ...((s?.search ?? []) as any[]).map((x) => x.id as string)];
    if (ids.length >= 4) break;
  }
  ids = [...new Set(ids)].slice(0, 12);
  if (!ids.length) return null;
  const d = await wd({ action: "wbgetentities", ids: ids.join("|"), props: "claims|labels|descriptions|sitelinks", languages: "it|en" });
  const ents = ids.map((id) => d?.entities?.[id]).filter(Boolean);
  const isVenue = (e: any) => claim(e, "P31").some((v: any) => VENUE_TYPES.has(v.id)) || claim(e, "P1083").length > 0;
  const e = ents.find(isVenue);
  if (!e) return null;

  const coords = claim(e, "P625")[0];
  const cap = claim(e, "P1083").map((v: any) => Number(String(v.amount).replace("+", ""))).filter((x: number) => x > 0);
  const date = (claim(e, "P1619")[0] ?? claim(e, "P571")[0])?.time as string | undefined;
  const refIds = [...claim(e, "P84"), ...claim(e, "P466"), ...claim(e, "P131")].map((v: any) => v.id).filter(Boolean).slice(0, 40);
  const names: Record<string, string> = {};
  if (refIds.length) {
    const r = await wd({ action: "wbgetentities", ids: [...new Set(refIds)].join("|"), props: "labels", languages: "it|en" }).catch(() => null);
    for (const [k, v] of Object.entries(r?.entities ?? {})) names[k] = label(v) ?? k;
  }
  const nm = (p: string) => claim(e, p).map((v: any) => names[v.id]).filter(Boolean) as string[];
  const title = e.sitelinks?.itwiki?.title ?? e.sitelinks?.enwiki?.title;
  const lang = e.sitelinks?.itwiki ? "it" : "en";
  let extract: string | undefined;
  if (title) {
    const r = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, { signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (r?.ok) extract = (await r.json())?.extract;
  }
  return {
    qid: e.id,
    label: label(e) ?? name,
    description: e.descriptions?.it?.value ?? e.descriptions?.en?.value,
    ...(cap.length ? { capacity: Math.max(...cap) } : {}),
    ...(coords ? { lat: coords.latitude, lon: coords.longitude } : {}),
    ...(claim(e, "P18")[0] ? { image: commonsUrl(claim(e, "P18")[0]) } : {}),
    ...(date ? { opened: date.slice(1, 5) } : {}),
    architect: nm("P84"),
    tenants: nm("P466"),
    ...(nm("P131")[0] ? { place: nm("P131")[0] } : {}),
    ...(extract ? { extract } : {}),
    ...(title ? { wikiUrl: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}` } : {}),
  };
}
