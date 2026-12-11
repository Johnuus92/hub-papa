"use client";

import type * as ML from "maplibre-gl";

/**
 * Mappe gratuite e senza chiave: OpenFreeMap (dati OpenStreetMap, tile vettoriali).
 * Le etichette si mostrano in italiano quando OSM ha il nome italiano (name:it), altrimenti nel nome locale.
 */
export const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

let lib: Promise<typeof ML> | null = null;
export function loadMapLibre(): Promise<typeof ML> {
  lib ??= import("maplibre-gl").then((m) => ((m as unknown as { default?: typeof ML }).default ?? (m as unknown as typeof ML)));
  return lib;
}

/** Sostituisce il testo delle etichette con il nome italiano. */
export function italianLabels(map: ML.Map) {
  const style = map.getStyle();
  for (const layer of style?.layers ?? []) {
    if (layer.type !== "symbol") continue;
    const field = map.getLayoutProperty(layer.id, "text-field");
    if (!field) continue;
    const json = JSON.stringify(field);
    // solo le etichette di nomi (non numeri civici, sigle delle strade, ecc.)
    if (!/name/.test(json) || /ref|housenumber/.test(json)) continue;
    map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:it"], ["get", "name:latin"], ["get", "name"]]);
  }
}

/** Crea una mappa in italiano dentro un elemento. */
export async function createMap(el: HTMLElement, opts: { center: [number, number]; zoom: number; interactive?: boolean }) {
  const maplibre = await loadMapLibre();
  const map = new maplibre.Map({
    container: el,
    style: MAP_STYLE,
    center: opts.center,
    zoom: opts.zoom,
    interactive: opts.interactive ?? true,
    attributionControl: { compact: true },
    renderWorldCopies: true,
  });
  map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-left");
  map.on("style.load", () => italianLabels(map));
  return { map, maplibre };
}

/** Pallino colorato da usare come segnaposto. */
export function dotEl(color: string, title: string) {
  const d = document.createElement("div");
  d.title = title;
  d.style.cssText = `width:18px;height:18px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)`;
  return d;
}
