"use client";

import { useState } from "react";
import Link from "next/link";
import type { LiveMatch } from "@/lib/sport";

/** Stemma della squadra (da ESPN), o un cerchio con l'iniziale. */
export function Crest({ src, name, size = 22 }: { src?: string; name: string; size?: number }) {
  const [bad, setBad] = useState("");
  if (!src || bad === src) return <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-hover text-[0.7em] font-bold text-muted" style={{ width: size, height: size }}>{name.slice(0, 1)}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- stemmi da ESPN
  return <img src={src} alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} referrerPolicy="no-referrer" loading="lazy" onError={() => setBad(src)} />;
}

export function LiveDot() {
  return (
    <span className="relative inline-flex h-2 w-2" aria-hidden>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-critical opacity-60" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-critical" />
    </span>
  );
}

/** Una riga partita: stato a sinistra, squadre una sopra l'altra, punteggio a destra. */
export function MatchRow({ m, fav }: { m: LiveMatch; fav: Set<string> }) {
  const live = m.state === "in";
  const team = (t: LiveMatch["home"], other: LiveMatch["home"]) => {
    const lost = m.state === "post" && (other.winner || (!t.winner && Number(t.score) < Number(other.score)));
    return (
      <span className={`flex items-center gap-2 ${lost ? "text-muted" : ""}`}>
        <Crest src={t.logo} name={t.name} />
        <span className={`min-w-0 flex-1 truncate ${fav.has(t.id) ? "font-bold" : ""}`}>{t.name}</span>
        <span className={`w-7 text-right font-bold tabular-nums ${live ? "text-critical" : ""}`}>{t.score ?? ""}</span>
      </span>
    );
  };
  return (
    <li>
      <Link
        href={`/sport/partita?l=${encodeURIComponent(m.league)}&id=${m.id}`}
        className={`flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-hover ${fav.has(m.home.id) || fav.has(m.away.id) ? "bg-primary/5" : ""}`}
      >
        <span className={`flex w-[4.5rem] shrink-0 flex-col items-start text-[0.85em] tabular-nums ${live ? "font-semibold text-critical" : "text-muted"}`}>
          <span className="flex items-center gap-1.5">
            {live && <LiveDot />}
            {m.status}
          </span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          {team(m.home, m.away)}
          {team(m.away, m.home)}
        </span>
      </Link>
    </li>
  );
}
