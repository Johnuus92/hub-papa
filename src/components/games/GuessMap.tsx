"use client";

import { useEffect, useRef } from "react";
import type * as L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface LatLon {
  lat: number;
  lon: number;
}

/** Mappa del mondo (OpenStreetMap, gratuita) per indicare un punto; dopo la risposta mostra anche la posizione giusta. */
export default function GuessMap({ guess, answer, onPick, disabled }: { guess: LatLon | null; answer: LatLon | null; onPick: (p: LatLon) => void; disabled: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const lib = useRef<typeof L | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pick = useRef(onPick);
  const off = useRef(disabled);
  useEffect(() => {
    pick.current = onPick;
    off.current = disabled;
  }, [onPick, disabled]);

  useEffect(() => {
    let dead = false;
    void import("leaflet").then((mod) => {
      const Lf = (mod as unknown as { default?: typeof L }).default ?? (mod as unknown as typeof L);
      if (dead || !box.current || map.current) return;
      lib.current = Lf;
      const m = Lf.map(box.current, { worldCopyJump: true, minZoom: 1, zoomControl: true }).setView([30, 10], 2);
      Lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(m);
      layer.current = Lf.layerGroup().addTo(m);
      m.on("click", (e: L.LeafletMouseEvent) => {
        if (!off.current) pick.current({ lat: e.latlng.lat, lon: ((((e.latlng.lng + 180) % 360) + 360) % 360) - 180 });
      });
      map.current = m;
      draw();
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la mappa si crea una volta sola
  }, []);

  function draw() {
    const Lf = lib.current;
    const g = layer.current;
    if (!Lf || !g || !map.current) return;
    g.clearLayers();
    const dot = (p: LatLon, color: string, label: string) =>
      Lf.circleMarker([p.lat, p.lon], { radius: 9, color: "#fff", weight: 3, fillColor: color, fillOpacity: 1 }).bindTooltip(label).addTo(g);
    if (guess) dot(guess, "#2563eb", "La tua risposta");
    if (answer) {
      dot(answer, "#16a34a", "Posizione giusta");
      if (guess) {
        Lf.polyline([[guess.lat, guess.lon], [answer.lat, answer.lon]], { color: "#111", weight: 2, dashArray: "6 6" }).addTo(g);
        map.current.fitBounds(Lf.latLngBounds([[guess.lat, guess.lon], [answer.lat, answer.lon]]).pad(0.3), { maxZoom: 8 });
      } else map.current.setView([answer.lat, answer.lon], 5);
    } else if (!guess) map.current.setView([30, 10], 2);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ridisegna quando cambiano i punti
  useEffect(draw, [guess?.lat, guess?.lon, answer?.lat, answer?.lon]);

  return <div ref={box} className="h-full min-h-72 w-full overflow-hidden rounded-2xl border border-line" style={{ cursor: disabled ? "default" : "crosshair" }} aria-label="Mappa: clicca per indicare dove è stata scattata la foto" />;
}
