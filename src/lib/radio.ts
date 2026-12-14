"use client";

import type { RadioStation } from "./types";

/**
 * Radio Browser (radio-browser.info): archivio libero e gratuito di radio in streaming, senza chiave.
 * Si interroga dal browser; se un server non risponde si prova il successivo.
 * Il browser blocca l'audio http dentro una pagina https: i flussi http si provano in https (molte radio
 * rispondono a entrambi), per alcune radio c'è il flusso ufficiale sicuro, e se uno non va si prova il successivo.
 */
const SERVERS = ["https://de1.api.radio-browser.info", "https://de2.api.radio-browser.info", "https://fi1.api.radio-browser.info", "https://all.api.radio-browser.info"];

/* eslint-disable @typescript-eslint/no-explicit-any -- JSON esterno */
async function rb(path: string): Promise<any> {
  let last: unknown;
  for (const s of SERVERS) {
    try {
      const r = await fetch(`${s}/json/${path}`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) return await r.json();
      last = new Error(String(r.status));
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? new Error("Archivio delle radio non raggiungibile") : new Error("Archivio delle radio non raggiungibile");
}

/**
 * Flussi ufficiali sicuri (https/HLS) per radio il cui indirizzo nell'archivio è solo http.
 * Chiave: nome normalizzato (minuscole, senza simboli). Si usano per primi, poi gli altri come riserva.
 */
const OFFICIAL: { match: RegExp; url: string }[] = [
  // Radio 24 - Il Sole 24 Ore (HLS su Akamai, lo stesso del sito radio24.ilsole24ore.com)
  { match: /^radio ?24\b/, url: "https://ilsole24ore-radio.akamaized.net/hls/live/2035301/radio24/playlist-64000.m3u8" },
];

const norm = (n: string) => n.toLowerCase().replace(/[^a-z0-9àèéìòù]+/g, " ").trim();
const secure = (u: string) => u.replace(/^http:\/\//i, "https://");

/** Indirizzo da suonare per primo e riserve (ufficiale, poi https originali, poi http portati a https). */
export function playable(s: RadioStation): { url: string; alts: string[] } {
  const off = OFFICIAL.find((o) => o.match.test(norm(s.name)))?.url;
  const all = [off, s.url, ...(s.alts ?? [])].filter((u): u is string => !!u).map(secure);
  const uniq = [...new Set(all)];
  return { url: uniq[0], alts: uniq.slice(1) };
}

/** Quanto è affidabile un flusso nel browser: https nativo o HLS meglio di http convertito. */
const score = (x: any) => {
  const u = String(x.url_resolved || x.url);
  return (/^https:/i.test(u) ? 2 : 0) + (x.hls == 1 || /\.m3u8/i.test(u) ? 1 : 0);
};

const toStation = (x: any): RadioStation => ({
  id: String(x.stationuuid),
  name: String(x.name ?? "").trim() || "Radio",
  url: secure(String(x.url_resolved || x.url)),
  ...(x.favicon ? { favicon: String(x.favicon) } : {}),
  ...(x.country ? { country: String(x.country) } : {}),
  ...(x.tags ? { tags: String(x.tags) } : {}),
  ...(x.codec ? { codec: String(x.codec) } : {}),
  ...(x.bitrate ? { bitrate: Number(x.bitrate) } : {}),
  ...(x.homepage ? { homepage: String(x.homepage) } : {}),
});

export async function searchStations(q: { name?: string; tag?: string; country?: string; limit?: number }): Promise<RadioStation[]> {
  const p = new URLSearchParams({ hidebroken: "true", order: "clickcount", reverse: "true", limit: String(q.limit ?? 60) });
  if (q.name) p.set("name", q.name);
  if (q.tag) p.set("tag", q.tag);
  if (q.country) p.set("countrycode", q.country);
  const list = (await rb(`stations/search?${p}`)) as any[];
  // Raggruppa le voci con lo stesso nome (stessa radio inserita più volte): resta la più ascoltata,
  // ma suona per primo il flusso più affidabile e gli altri fanno da riserva.
  const groups = new Map<string, any[]>();
  for (const x of list) {
    const k = norm(String(x.name ?? ""));
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  return [...groups.values()].map((g) => {
    const s = toStation(g[0]);
    const urls = [...g].sort((a, b) => score(b) - score(a)).map((x) => secure(String(x.url_resolved || x.url)));
    const uniq = [...new Set(urls)];
    return { ...s, url: uniq[0], ...(uniq.length > 1 ? { alts: uniq.slice(1, 5) } : {}) };
  });
}

/** Segnala l'ascolto all'archivio (serve a tenere in ordine le più ascoltate; facoltativo). */
export function countClick(id: string) {
  void rb(`url/${encodeURIComponent(id)}`).catch(() => {});
}
