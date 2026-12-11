"use client";

import { useEffect, useRef } from "react";
import type * as ML from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { createMap, dotEl } from "@/lib/maps";

export interface LatLon {
  lat: number;
  lon: number;
}

const LINE = "dove-linea";

/** Mappa del mondo in italiano per indicare un punto; dopo la risposta mostra anche la posizione giusta. */
export default function GuessMap({ guess, answer, onPick, disabled }: { guess: LatLon | null; answer: LatLon | null; onPick: (p: LatLon) => void; disabled: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<ML.Map | null>(null);
  const lib = useRef<Awaited<ReturnType<typeof createMap>>["maplibre"] | null>(null);
  const markers = useRef<ML.Marker[]>([]);
  const pick = useRef(onPick);
  const off = useRef(disabled);
  const pts = useRef({ guess, answer });
  useEffect(() => {
    pick.current = onPick;
    off.current = disabled;
    pts.current = { guess, answer };
  }, [onPick, disabled, guess, answer]);

  function draw() {
    const m = map.current;
    const L = lib.current;
    if (!m || !L || !m.isStyleLoaded()) return;
    const { guess: g, answer: a } = pts.current;
    markers.current.forEach((x) => x.remove());
    markers.current = [];
    if (g) markers.current.push(new L.Marker({ element: dotEl("#2563eb", "La tua risposta") }).setLngLat([g.lon, g.lat]).addTo(m));
    if (a) markers.current.push(new L.Marker({ element: dotEl("#16a34a", "Posizione giusta") }).setLngLat([a.lon, a.lat]).addTo(m));
    const src = m.getSource(LINE) as ML.GeoJSONSource | undefined;
    const data: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: g && a ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[g.lon, g.lat], [a.lon, a.lat]] } }] : [],
    };
    if (src) src.setData(data);
    else {
      m.addSource(LINE, { type: "geojson", data });
      m.addLayer({ id: LINE, type: "line", source: LINE, paint: { "line-color": "#111", "line-width": 2, "line-dasharray": [3, 3] } });
    }
    if (g && a) m.fitBounds(new L.LngLatBounds([g.lon, g.lat], [g.lon, g.lat]).extend([a.lon, a.lat]), { padding: 60, maxZoom: 8, duration: 800 });
    else if (a) m.flyTo({ center: [a.lon, a.lat], zoom: 5 });
    else if (!g) m.jumpTo({ center: [10, 30], zoom: 1 });
  }

  useEffect(() => {
    let dead = false;
    if (!box.current) return;
    void createMap(box.current, { center: [10, 30], zoom: 1 }).then(({ map: m, maplibre }) => {
      if (dead) return m.remove();
      map.current = m;
      lib.current = maplibre;
      m.on("click", (e) => {
        if (!off.current) pick.current({ lat: e.lngLat.lat, lon: e.lngLat.wrap().lng });
      });
      m.on("load", draw);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
    };
     
  }, []);
   
  useEffect(draw, [guess?.lat, guess?.lon, answer?.lat, answer?.lon]);

  return <div ref={box} className="h-full min-h-72 w-full overflow-hidden rounded-2xl border border-line" style={{ cursor: disabled ? "default" : "crosshair" }} aria-label="Mappa: clicca per indicare dove è stata scattata la foto" />;
}
