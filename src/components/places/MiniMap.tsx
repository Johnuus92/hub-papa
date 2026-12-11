"use client";

import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { createMap, dotEl } from "@/lib/maps";

/** Piccola mappa in italiano con il segnaposto del luogo. */
export default function MiniMap({ lat, lon, label }: { lat: number; lon: number; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dead = false;
    let remove = () => {};
    if (!box.current) return;
    void createMap(box.current, { center: [lon, lat], zoom: 15 }).then(({ map, maplibre }) => {
      if (dead) return map.remove();
      new maplibre.Marker({ element: dotEl("#dc2626", label) }).setLngLat([lon, lat]).addTo(map);
      remove = () => map.remove();
    });
    return () => {
      dead = true;
      remove();
    };
  }, [lat, lon, label]);
  return <div ref={box} className="h-48 w-full overflow-hidden rounded-xl border border-line" aria-label={`Mappa: ${label}`} />;
}
