"use client";

import { useState } from "react";
import type { MatchDetail } from "@/lib/sport";
import { minuteOfLabel } from "./util";
import Replay3D from "./Replay3D";

/** Colori delle due squadre per i grafici: quelli della fonte, se abbastanza diversi tra loro. */
export function sideColors(m: MatchDetail): { home: string; away: string } {
  const hex = (h: string) => {
    const n = parseInt(h.replace("#", ""), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  if (m.colors && /^#[0-9a-f]{6}$/i.test(m.colors.home) && /^#[0-9a-f]{6}$/i.test(m.colors.away)) {
    const [a, b] = [hex(m.colors.home), hex(m.colors.away)];
    if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 90) return m.colors;
    return { home: m.colors.home, away: "#64748b" };
  }
  return { home: "#257de0", away: "#f47230" };
}

/**
 * Andamento: chi spingeva, minuto per minuto. Sopra la linea la squadra di casa, sotto gli ospiti.
 * Con Sofascore è il loro «momentum»; senza, una stima dell'hub sulla cronaca.
 */
export default function Momentum({ m, show3d, set3d }: { m: MatchDetail; show3d: boolean; set3d: (v: boolean) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = m.momentum;
  if (data.length < 2) return null;
  const c = sideColors(m);
  const W = 10;
  const len = Math.max(91, data.length);
  const H = 56;
  // curva morbida: media mobile leggera
  const sm = data.map((_, i) => (data[i - 1] ?? data[i]) * 0.25 + data[i] * 0.5 + (data[i + 1] ?? data[i]) * 0.25);
  const pts = sm.map((v, i) => [i * W + W / 2, H - v * (H - 4)] as const);
  let d = `M ${pts[0][0]} ${H}`;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i === 0) d += ` L ${x} ${y}`;
    else {
      const [px, py] = pts[i - 1];
      const mx = (px + x) / 2;
      d += ` C ${mx} ${py}, ${mx} ${y}, ${x} ${y}`;
    }
  }
  d += ` L ${pts[pts.length - 1][0]} ${H} Z`;
  const goals = m.events.filter((e) => e.side && (e.kind === "gol" || e.kind === "rigore" || e.kind === "autogol"));
  const v = hover !== null ? data[hover] : null;
  return (
    <section className="card">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold uppercase tracking-wide">
          Andamento
          <button className={`rounded-full border px-2 text-[0.75em] font-bold ${show3d ? "border-transparent text-white" : "border-line"}`} style={show3d ? { background: "var(--c1)" } : undefined} onClick={() => set3d(!show3d)} aria-pressed={show3d}>
            3D
          </button>
        </h2>
        <span className="flex gap-4 text-[0.85em] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.home }} />{m.home.name}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.away }} />{m.away.name}</span>
        </span>
      </div>
      {show3d ? (
        <Replay3D m={m} colors={c} />
      ) : (
        <div className="relative">
          <svg viewBox={`0 -16 ${len * W} ${2 * H + 50}`} className="w-full" role="img" aria-label="Andamento della partita minuto per minuto" onMouseLeave={() => setHover(null)}>
            <defs>
              <clipPath id="mo-top"><rect x="0" y="-16" width={len * W} height={H + 16} /></clipPath>
              <clipPath id="mo-bot"><rect x="0" y={H} width={len * W} height={H + 20} /></clipPath>
            </defs>
            <rect x="0" y="0" width={len * W} height={H} fill={c.home} opacity=".07" />
            <rect x="0" y={H} width={len * W} height={H} fill={c.away} opacity=".07" />
            <path d={d} fill={c.home} clipPath="url(#mo-top)" opacity=".85" />
            <path d={d} fill={c.away} clipPath="url(#mo-bot)" opacity=".85" />
            <line x1="0" x2={len * W} y1={H} y2={H} className="stroke-line" strokeWidth="1" />
            <line x1={45.5 * W} x2={45.5 * W} y1={0} y2={2 * H} className="stroke-muted" strokeWidth="1" strokeDasharray="4 4" opacity=".6" />
            {data.map((_, i) => (
              <rect key={i} x={i * W} y={-16} width={W} height={2 * H + 32} fill="transparent" onMouseEnter={() => setHover(i)} />
            ))}
            {hover !== null && <line x1={hover * W + W / 2} x2={hover * W + W / 2} y1={0} y2={2 * H} className="stroke-foreground" strokeWidth="1" opacity=".4" />}
            {goals.map((g, i) => {
              const x = Math.min(len - 1, minuteOfLabel(g.minute)) * W + W / 2;
              const home = g.kind === "autogol" ? g.side === "away" : g.side === "home";
              return (
                <g key={i} transform={`translate(${x} ${home ? -8 : 2 * H + 9})`}>
                  <circle r={6} fill="#fff" stroke={home ? c.home : c.away} strokeWidth={2.2} />
                  <circle r={2} fill={home ? c.home : c.away} />
                  <title>{`Gol ${g.minute}${g.player ? ` · ${g.player}` : ""}`}</title>
                </g>
              );
            })}
            {[0, 45, 90].filter((t) => t < len).map((t) => (
              <text key={t} x={t * W + W / 2} y={2 * H + 32} textAnchor="middle" fontSize="11" className="fill-muted">{t}&apos;</text>
            ))}
          </svg>
          {hover !== null && v !== null && (
            <div className="pointer-events-none absolute top-0 rounded-lg bg-[var(--chart-tooltip-bg)] px-2 py-1 text-[0.8em] text-[var(--chart-tooltip-text)] ring-1 ring-[var(--border-default)] shadow" style={{ left: `${Math.min(85, (hover / len) * 100)}%` }}>
              {hover}&apos; · {Math.abs(v) < 0.08 ? "equilibrio" : `spinge ${v > 0 ? m.home.name : m.away.name}`}
            </div>
          )}
        </div>
      )}
      <p className="mt-1 text-[0.8em] text-muted">
        {m.source === "sofascore" ? "Momentum di Sofascore." : "Stima dell'hub sulla cronaca: tiri, calci d'angolo, punizioni e rigori guadagnati."}
        {show3d && " Nel 3D le colline sono le zone dove si gioca: più alte dove ci sono tiri e pressione."}
      </p>
    </section>
  );
}
