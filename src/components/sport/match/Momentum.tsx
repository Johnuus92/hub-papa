"use client";

import { useState } from "react";
import { minuteOfLabel, type MatchDetail } from "./util";

/**
 * Momentum: chi stava spingendo, minuto per minuto. Barre verso l'alto = squadra di casa, verso il basso = ospiti.
 * È calcolato dall'hub sulla cronaca (tiri, corner, punizioni e rigori guadagnati), non è un dato ufficiale.
 */
export default function Momentum({ m }: { m: MatchDetail }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = m.momentum;
  if (data.length < 2) return null;
  const W = 10; // larghezza di un minuto nel disegno
  const len = Math.max(91, data.length);
  const H = 60; // metà altezza
  const goals = m.events.filter((e) => e.side && (e.kind === "gol" || e.kind === "rigore" || e.kind === "autogol"));
  const ticks = [0, 15, 30, 45, 60, 75, 90].filter((t) => t < len);
  const v = hover !== null ? data[hover] : null;
  return (
    <section className="card">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Momentum</h2>
        <span className="flex gap-4 text-[0.85em] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-series-1" />{m.home.name}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-series-2" />{m.away.name}</span>
        </span>
      </div>
      <div className="relative">
        <svg viewBox={`0 -14 ${len * W} ${2 * H + 52}`} className="w-full" role="img" aria-label="Momentum della partita minuto per minuto" onMouseLeave={() => setHover(null)}>
          <line x1="0" x2={len * W} y1={H} y2={H} className="stroke-line" strokeWidth="1" />
          <line x1={45.5 * W} x2={45.5 * W} y1={-4} y2={2 * H + 4} className="stroke-muted" strokeWidth="1" strokeDasharray="4 4" opacity=".6" />
          {data.map((val, i) => {
            const h = Math.max(Math.abs(val) * (H - 4), val ? 1.5 : 0);
            return (
              <g key={i} onMouseEnter={() => setHover(i)}>
                <rect x={i * W} y={-14} width={W} height={2 * H + 28} fill="transparent" />
                {h > 0 && <rect x={i * W + 1} y={val > 0 ? H - h - 1 : H + 1} width={W - 2} height={h} rx="2" className={val > 0 ? "fill-series-1" : "fill-series-2"} opacity={hover === null || hover === i ? 1 : 0.55} />}
              </g>
            );
          })}
          {goals.map((g, i) => {
            const x = Math.min(len - 1, minuteOfLabel(g.minute)) * W + W / 2;
            const scorerHome = g.kind === "autogol" ? g.side === "away" : g.side === "home";
            return (
              <text key={i} x={x} y={scorerHome ? -2 : 2 * H + 14} textAnchor="middle" fontSize="13">
                ⚽
              </text>
            );
          })}
          {ticks.map((t) => (
            <text key={t} x={t * W + W / 2} y={2 * H + 34} textAnchor="middle" fontSize="11" className="fill-muted">
              {t === 45 ? "Int." : `${t}'`}
            </text>
          ))}
        </svg>
        {hover !== null && v !== null && (
          <div className="pointer-events-none absolute top-0 rounded-lg bg-foreground px-2 py-1 text-[0.8em] text-background shadow" style={{ left: `${Math.min(85, (hover / len) * 100)}%` }}>
            {hover}&apos; · {Math.abs(v) < 0.08 ? "equilibrio" : `spinge ${v > 0 ? m.home.name : m.away.name}`}
          </div>
        )}
      </div>
      <p className="mt-1 text-[0.8em] text-muted">
        {m.source === "sofascore" ? "Momentum di Sofascore." : "Stima dell'hub sulla cronaca: tiri, calci d'angolo, punizioni e rigori guadagnati."}
      </p>
    </section>
  );
}
