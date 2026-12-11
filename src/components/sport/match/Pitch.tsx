"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import AvgPositions from "./AvgPositions";
import { pitchRows, type MatchDetail, type MatchLineup, type MatchPlayer } from "@/lib/sport";
import { Crest } from "../MatchRow";
import { Card, Face, Rating } from "./bits";

type Pick = (p: MatchPlayer, side: "home" | "away") => void;

function Chip({ p, photo, onPick }: { p: MatchPlayer; photo?: string; onPick: () => void }) {
  return (
    <button onClick={onPick} className="group flex w-[5.5rem] flex-col items-center gap-0.5 text-white focus-visible:outline-none" title={p.name}>
      <span className="relative">
        <Face p={p} photo={photo} size={42} ring="rgba(255,255,255,.85)" />
        {p.rating !== undefined && (
          <span className="absolute -right-3 -top-1">
            <Rating r={p.rating} small />
          </span>
        )}
        <span className="absolute -bottom-1 -left-2 flex gap-0.5">
          {p.goals > 0 && <span className="text-[0.75em] drop-shadow">{"⚽".repeat(Math.min(p.goals, 3))}</span>}
          {p.red ? <Card red /> : p.yellow ? <Card /> : null}
        </span>
        {p.subOut !== undefined && (
          <span className="absolute -bottom-1 -right-2 rounded-full bg-white p-0.5 text-critical" title={`Uscito ${p.subOut}`}>
            <ArrowDown size={10} strokeWidth={3} />
          </span>
        )}
      </span>
      <span className="mt-0.5 max-w-full truncate rounded px-1 text-[0.78em] font-semibold leading-tight group-hover:bg-black/30 group-focus-visible:bg-black/40">
        {(p.photo ?? photo) && p.jersey && <span className="opacity-75">{p.jersey} </span>}
        {p.short}
      </span>
    </button>
  );
}

function Half({ l, side, photos, onPick }: { l: MatchLineup; side: "home" | "away"; photos: Record<string, string>; onPick: Pick }) {
  const rows = pitchRows(l);
  const k = Math.max(1, rows.length - 1);
  return (
    <>
      {rows.map((row, i) => {
        const x = 5 + (i / k) * 39; // dal portiere (5%) alle punte (44%)
        return row.map((p, j) => {
          // in casa si attacca verso destra: la sinistra del giocatore è in alto; per gli ospiti il contrario
          const y = ((j + 1) / (row.length + 1)) * 100;
          return (
            <div key={p.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${side === "home" ? x : 100 - x}%`, top: `${side === "home" ? y : 100 - y}%` }}>
              <Chip p={p} photo={photos[p.name]} onPick={() => onPick(p, side)} />
            </div>
          );
        });
      })}
    </>
  );
}

/** Campo con le due formazioni affrontate, panchine e allenatori sotto. */
export default function Pitch({ m, photos, onPick }: { m: MatchDetail; photos: Record<string, string>; onPick: Pick }) {
  const home = m.lineups.find((l) => l.side === "home");
  const away = m.lineups.find((l) => l.side === "away");
  const avg = (l?: MatchLineup) => {
    const r = [...(l?.starters ?? []), ...(l?.bench ?? [])].filter((p) => p.rating !== undefined).map((p) => p.rating!);
    return r.length ? Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 10) / 10 : undefined;
  };
  const [mode, setMode] = useState<"form" | "avg">("form");
  return (
    <div className="flex flex-col gap-4">
      {m.sofaId !== undefined && (
        <div className="flex gap-2" role="group" aria-label="Vista formazioni">
          <button className={`chip ${mode === "form" ? "chip-active" : ""}`} onClick={() => setMode("form")}>Formazione</button>
          <button className={`chip ${mode === "avg" ? "chip-active" : ""}`} onClick={() => setMode("avg")}>Posizioni medie</button>
        </div>
      )}
      {mode === "avg" && m.sofaId !== undefined ? (
        <AvgPositions m={m} onPick={onPick} />
      ) : (
      <section className="card p-3">
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          {[home, away].map((l, i) =>
            l ? (
              <span key={i} className={`flex items-center gap-2 font-semibold ${i ? "flex-row-reverse" : ""}`}>
                <Crest src={i ? m.away.logo : m.home.logo} name={i ? m.away.name : m.home.name} />
                {i ? m.away.name : m.home.name}
                {l.formation && <span className="rounded-md bg-hover px-2 text-[0.85em] font-medium">{l.formation}</span>}
                <Rating r={avg(l)} />
              </span>
            ) : (
              <span key={i} />
            ),
          )}
        </div>
        <div className="relative w-full overflow-hidden rounded-xl" style={{ aspectRatio: "105 / 62", background: "repeating-linear-gradient(90deg,#2f8a4c 0 9.52%,#2a8046 9.52% 19.04%)" }}>
          <svg viewBox="0 0 105 68" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <g fill="none" stroke="rgba(255,255,255,.55)" strokeWidth=".35">
              <rect x="1" y="1" width="103" height="66" />
              <line x1="52.5" y1="1" x2="52.5" y2="67" />
              <circle cx="52.5" cy="34" r="9.15" />
              <rect x="1" y="13.85" width="16.5" height="40.3" />
              <rect x="87.5" y="13.85" width="16.5" height="40.3" />
              <rect x="1" y="24.85" width="5.5" height="18.3" />
              <rect x="98.5" y="24.85" width="5.5" height="18.3" />
            </g>
          </svg>
          {home && <Half l={home} side="home" photos={photos} onPick={onPick} />}
          {away && <Half l={away} side="away" photos={photos} onPick={onPick} />}
        </div>
        <p className="mt-2 px-1 text-[0.8em] text-muted">Tocca un giocatore per le sue statistiche.{" "}
          {m.source === "sofascore" ? "Voti di Sofascore." : "I voti sono una stima dell'hub calcolata da gol, assist, tiri, parate, falli e cartellini."}</p>
      </section>
      )}
      <section className="card grid gap-6 md:grid-cols-2">
        {[home, away].map((l, i) => (
          <div key={i}>
            <h3 className="mb-2 font-semibold">Panchina {i ? m.away.name : m.home.name}</h3>
            {l?.coach && <p className="mb-2 text-[0.9em] text-muted">Allenatore: <span className="font-medium text-foreground">{l.coach}</span></p>}
            <ul className="flex flex-col">
              {(l?.bench ?? []).map((p) => (
                <li key={p.id}>
                  <button className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left hover:bg-hover" onClick={() => onPick(p, i ? "away" : "home")}>
                    <Face p={p} photo={photos[p.name]} size={30} />
                    <span className="w-6 text-right text-[0.85em] tabular-nums text-muted">{p.jersey}</span>
                    <span className={`min-w-0 flex-1 truncate ${p.subIn !== undefined ? "font-medium" : "text-muted"}`}>{p.name}</span>
                    {p.subIn !== undefined && (
                      <span className="flex items-center gap-0.5 text-[0.85em] text-primary">
                        <ArrowUp size={12} strokeWidth={3} />
                        {p.subIn}
                      </span>
                    )}
                    {p.goals > 0 && <span className="text-[0.8em]">{"⚽".repeat(Math.min(p.goals, 3))}</span>}
                    {p.red ? <Card red /> : p.yellow ? <Card /> : null}
                    <Rating r={p.rating} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
