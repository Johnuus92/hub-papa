import "server-only";
import { cacheLife } from "next/cache";
import { XMLParser } from "fast-xml-parser";

/**
 * Offerte luce e gas del mercato libero dagli open data del Portale Offerte di ARERA
 * (pubblici e gratuiti, aggiornati ogni giorno). Teniamo solo le offerte per la casa,
 * valide in tutta Italia, non abbinate (luce+gas), con i prezzi del venditore.
 */
const BASE = "https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML";
const MAX_BYTES = 80 * 1024 * 1024;

export type Service = "luce" | "gas";

interface Interval { a: number; z: number; p: number; f: string }
interface Component { area: string; unit: string; iv: Interval[] }
export interface CompactOffer {
  code: string;
  name: string;
  site: string;
  url: string;
  pricing: "fisso" | "variabile";
  comps: Component[];
}

export function fileUrl(service: Service, d: Date) {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const ymd = `${y}${String(m).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  return `${BASE}/${y}_${m}/PO_Offerte_${service === "luce" ? "E" : "G"}_MLIBERO_${ymd}.xml`;
}

async function download(url: string): Promise<string | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(40_000), headers: { "User-Agent": "HubPersonale/1.0" } });
  if (!res.ok || !res.body) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text.includes("<") ? text : null;
}

type Node = Record<string, unknown>;
const ARRAYS = new Set(["offerta", "Offerta", "ComponenteImpresa", "IntervalloPrezzi", "ZoneOfferta", "Sconto"]);

/** Primo valore con quella chiave, cercando in profondità. */
function deep(node: unknown, key: string): unknown {
  if (!node || typeof node !== "object") return undefined;
  if (Array.isArray(node)) {
    for (const n of node) {
      const v = deep(n, key);
      if (v !== undefined) return v;
    }
    return undefined;
  }
  const o = node as Node;
  if (key in o) return o[key];
  for (const v of Object.values(o)) {
    const r = deep(v, key);
    if (r !== undefined) return r;
  }
  return undefined;
}
const str = (v: unknown) => (v == null ? "" : String(v).trim());
const num = (v: unknown) => {
  const n = Number(str(v).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

function collectOffers(node: unknown, out: Node[]) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach((n) => collectOffers(n, out));
  const o = node as Node;
  if ("IdentificativiOfferta" in o) return void out.push(o);
  Object.values(o).forEach((v) => collectOffers(v, out));
}

export function parseOffers(xml: string): CompactOffer[] {
  const parser = new XMLParser({
    ignoreAttributes: true,
    removeNSPrefix: true,
    parseTagValue: false,
    isArray: (name) => ARRAYS.has(name),
  });
  const raw: Node[] = [];
  collectOffers(parser.parse(xml), raw);
  const out: CompactOffer[] = [];
  for (const o of raw) {
    const det = (o.DettaglioOfferta ?? {}) as Node;
    if (str(deep(det, "TIPO_CLIENTE")) !== "01") continue; // solo uso domestico
    if (str(deep(det, "OFFERTA_SINGOLA")) === "NO") continue; // niente offerte abbinate
    const tipo = str(deep(det, "TIPO_OFFERTA"));
    if (tipo !== "01" && tipo !== "02") continue;
    if (o.ZoneOfferta && (o.ZoneOfferta as unknown[]).length) continue; // solo nazionali
    const comps: Component[] = [];
    for (const c of ((o.ComponenteImpresa ?? []) as Node[])) {
      const area = str(c.MACROAREA);
      const iv: Interval[] = [];
      let unit = "";
      for (const i of ((c.IntervalloPrezzi ?? []) as Node[])) {
        const p = num(i.PREZZO);
        if (!Number.isFinite(p)) continue;
        unit = unit || str(i.UNITA_MISURA);
        iv.push({
          a: Number.isFinite(num(i.CONSUMO_DA)) ? num(i.CONSUMO_DA) : 0,
          z: Number.isFinite(num(i.CONSUMO_A)) && num(i.CONSUMO_A) > 0 ? num(i.CONSUMO_A) : Infinity,
          p,
          f: str(i.FASCIA_COMPONENTE),
        });
      }
      if (iv.length) comps.push({ area, unit, iv });
    }
    if (!comps.length) continue;
    const site = str(deep(det, "URL_SITO_VENDITORE"));
    let host = "";
    try {
      host = new URL(site.startsWith("http") ? site : `https://${site}`).hostname.replace(/^www\./, "");
    } catch {
      host = site;
    }
    const url = str(deep(det, "URL_OFFERTA")) || site;
    out.push({
      code: str(deep(o.IdentificativiOfferta, "COD_OFFERTA")),
      name: str(deep(det, "NOME_OFFERTA")) || "Offerta",
      site: host,
      url: /^https?:\/\//.test(url) ? url : url ? `https://${url}` : "",
      pricing: tipo === "01" ? "fisso" : "variabile",
      comps,
    });
  }
  return out;
}

/** Offerte del giorno (o dei giorni precedenti, se il file di oggi non c'è ancora). In cache per qualche ora. */
export async function getOffers(service: Service): Promise<{ date: string; offers: CompactOffer[] }> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 6 * 3600, expire: 3 * 86400 });
  const now = Date.now();
  for (let back = 0; back < 7; back++) {
    const d = new Date(now - back * 86400000);
    const xml = await download(fileUrl(service, d)).catch(() => null);
    if (!xml) continue;
    const offers = parseOffers(xml);
    if (offers.length) return { date: d.toISOString().slice(0, 10), offers };
  }
  throw new Error("I dati delle offerte ARERA non sono raggiungibili in questo momento");
}

/**
 * Costo annuo stimato della parte "venditore" (quota fissa, quota potenza, prezzo energia),
 * IVA, imposte e oneri di rete esclusi: sono uguali per tutti i venditori.
 * Per le offerte variabili il prezzo energia è lo spread sull'indice (PUN o PSV), indice escluso.
 */
export function sellerCost(o: CompactOffer, use: number, kw = 3): { annual: number; unit: number; fixed: number } | null {
  let fixed = 0;
  let unit = 0;
  for (const c of o.comps) {
    const inRange = c.iv.filter((i) => use >= i.a && use <= i.z);
    const list = inRange.length ? inRange : c.iv;
    // fasce orarie diverse: media semplice (stima)
    const byBand = new Map<string, number>();
    for (const i of list) if (!byBand.has(i.f)) byBand.set(i.f, i.p);
    const price = [...byBand.values()].reduce((a, b) => a + b, 0) / byBand.size;
    if (c.unit === "01") fixed += price; // €/anno (anche una tantum)
    else if (c.unit === "02") fixed += price * kw; // €/kW/anno
    else if (c.unit === "03" || c.unit === "") unit += price; // €/kWh o €/Smc
  }
  if (o.pricing === "fisso" && (unit <= 0.01 || unit > 3)) return null; // dati incompleti o anomali
  if (o.pricing === "variabile" && (unit < -0.2 || unit > 1)) return null;
  if (fixed < 0 || fixed > 600) return null;
  return { annual: fixed + unit * use, unit, fixed };
}
