"use client";

import { useState } from "react";
import type { MatchEvent, MatchPlayer } from "@/lib/sport";

/** Colore del voto: dal rosso (sotto 6) al verde scuro (8 e oltre). Il numero è sempre scritto. */
export function ratingColor(r: number) {
  return r >= 8 ? "#15803d" : r >= 7 ? "#22a35a" : r >= 6.5 ? "#65a30d" : r >= 6 ? "#d97706" : "#dc2626";
}
export function Rating({ r, small }: { r?: number; small?: boolean }) {
  if (r === undefined) return null;
  return (
    <span className={`inline-flex items-center justify-center rounded-md font-bold tabular-nums text-white ${small ? "px-1 text-[0.7em] leading-[1.35]" : "px-1.5 text-[0.85em]"}`} style={{ background: ratingColor(r) }} title="Voto stimato dall'hub">
      {r.toFixed(1)}
    </span>
  );
}

/** Foto del giocatore, o il numero di maglia se la foto non c'è. */
export function Face({ p, photo, size = 40, ring }: { p: MatchPlayer; photo?: string; size?: number; ring?: string }) {
  const [broken, setBroken] = useState("");
  const src = [p.photo, photo].find((x) => x && x !== broken);
  const style = { width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined };
  if (src)
    // eslint-disable-next-line @next/next/no-img-element -- foto da ESPN o Wikimedia Commons
    return <img src={src} alt="" className="shrink-0 rounded-full bg-white object-cover object-top" style={style} referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(src)} />;
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-white font-bold text-neutral-800" style={{ ...style, fontSize: size * 0.38 }}>
      {p.jersey ?? p.short.slice(0, 1)}
    </span>
  );
}

export function Card({ red }: { red?: boolean }) {
  return <span className={`inline-block h-3.5 w-2.5 rounded-[2px] ${red ? "bg-critical" : "bg-yellow-400"}`} aria-label={red ? "Espulso" : "Ammonito"} />;
}

const ICON: Record<MatchEvent["kind"], string> = { gol: "⚽", rigore: "⚽", autogol: "⚽", giallo: "", rosso: "", cambio: "⇄", altro: "✕" };
export function EventMark({ k }: { k: MatchEvent["kind"] }) {
  if (k === "giallo" || k === "rosso") return <Card red={k === "rosso"} />;
  return <span aria-hidden className={k === "cambio" ? "text-primary" : k === "autogol" ? "opacity-60" : ""}>{ICON[k]}</span>;
}
