"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import { appleMapsUrl, googleMapsUrl, searchPlaces, type Place } from "@/lib/places";

const MiniMap = dynamic(() => import("./MiniMap"), { ssr: false, loading: () => <div className="h-48 w-full animate-pulse rounded-xl bg-surface" /> });

interface Value {
  location: string;
  geo?: { lat: number; lon: number };
}

/** Campo indirizzo con suggerimenti (OpenStreetMap) e mappa sotto. */
export default function PlaceInput({ value, onChange, map = true }: { value: Value; onChange: (v: Value) => void; map?: boolean }) {
  const [text, setText] = useState(value.location);
  const [list, setList] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const typed = useRef(false);

  // cerca solo quando è la persona a scrivere (non quando il valore arriva da fuori)
  useEffect(() => {
    if (!typed.current) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(text, ctl.signal)
        .then((r) => {
          setList(r);
          setSel(0);
          setOpen(r.length > 0);
        })
        .catch(() => {});
    }, 350);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [text]);

  const pick = (p: Place) => {
    typed.current = false;
    setText(p.label);
    setOpen(false);
    onChange({ location: p.label, geo: { lat: p.lat, lon: p.lon } });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <MapPin size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          className="input w-full pl-9"
          value={text}
          placeholder="Via, piazza, locale, città…"
          aria-label="Luogo"
          onChange={(e) => {
            typed.current = true;
            setText(e.target.value);
            onChange({ location: e.target.value });
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!open) return;
            if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(s + 1, list.length - 1)));
            else if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
            else if (e.key === "Enter") (e.preventDefault(), pick(list[sel]));
            else if (e.key === "Escape") (e.stopPropagation(), setOpen(false));
          }}
        />
        {open && (
          <ul className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-line bg-background shadow-xl" role="listbox">
            {list.map((p, i) => (
              <li key={p.label} role="option" aria-selected={i === sel}>
                <button type="button" className={`flex w-full items-center gap-2 px-3 py-2 text-left ${i === sel ? "bg-hover" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
                  <MapPin size={14} className="shrink-0 text-muted" />
                  <span className="truncate">{p.label}</span>
                </button>
              </li>
            ))}
            <li className="px-3 py-1 text-right text-[0.72em] text-muted">© OpenStreetMap</li>
          </ul>
        )}
      </div>
      {map && value.location.trim() && <PlaceMap location={value.location} geo={value.geo} />}
    </div>
  );
}

/** Mappa del luogo (se ci sono le coordinate) e link per aprirlo nelle app di navigazione. */
export function PlaceMap({ location, geo }: Value) {
  return (
    <div className="flex flex-col gap-1.5">
      {geo && (
        <MiniMap lat={geo.lat} lon={geo.lon} label={location} />
      )}
      <div className="flex flex-wrap gap-2 text-[0.88em]">
        <a className="btn py-1" href={googleMapsUrl(location, geo)} target="_blank" rel="noreferrer">Apri in Google Maps</a>
        <a className="btn py-1" href={appleMapsUrl(location, geo)} target="_blank" rel="noreferrer">Apri in Apple Mappe</a>
      </div>
    </div>
  );
}
