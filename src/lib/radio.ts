"use client";

import type { RadioStation } from "./types";

/**
 * Radio Browser (radio-browser.info): archivio libero e gratuito di radio in streaming, senza chiave.
 * Si interroga dal browser; se un server non risponde si prova il successivo.
 * Il browser blocca l'audio http dentro una pagina https: i flussi http si provano in https (molte radio
 * rispondono a entrambi); se non va, il lettore lo dice.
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

const toStation = (x: any): RadioStation => ({
  id: String(x.stationuuid),
  name: String(x.name ?? "").trim() || "Radio",
  url: String(x.url_resolved || x.url).replace(/^http:\/\//i, "https://"),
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
  const seen = new Set<string>();
  return list
    .map(toStation)
    .filter((s) => {
      const k = s.name.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

/** Segnala l'ascolto all'archivio (serve a tenere in ordine le più ascoltate; facoltativo). */
export function countClick(id: string) {
  void rb(`url/${encodeURIComponent(id)}`).catch(() => {});
}
