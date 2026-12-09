"use client";

import { useState } from "react";
import { formatEur } from "@/lib/budget";

const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];

/** Linee anno per anno per gli scenari (stessa scala), con tooltip e vista tabella. */
export default function ProjectionChart({ series, invested }: { series: { label: string; values: number[] }[]; invested: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const years = invested.length - 1;
  const W = 800, H = 280, L = 70, R = 90, T = 10, B = 28;
  const max = Math.max(1, ...series.flatMap((s) => s.values), ...invested);
  const x = (i: number) => L + (i / Math.max(1, years)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString("it-IT", { maximumFractionDigits: 1 })} mln` : `${Math.round(v / 1000).toLocaleString("it-IT")}k`);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-4">
          {series.map((s, i) => (
            <span key={s.label} className="flex items-center gap-2"><span className="inline-block h-[3px] w-5 rounded" style={{ background: COLORS[i] }} />{s.label}</span>
          ))}
          <span className="flex items-center gap-2"><span className="inline-block w-5 border-t-2 border-dashed border-muted" />Versato (senza rendimento)</span>
        </div>
        <button className="btn py-1" onClick={() => setTable((t) => !t)}>{table ? "Mostra grafico" : "Mostra tabella"}</button>
      </div>

      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full text-right tabular-nums">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th className="py-1 text-left font-medium">Anno</th>
                <th className="py-1 font-medium">Versato</th>
                {series.map((s) => <th key={s.label} className="py-1 font-medium">{s.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {invested.map((v, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td className="py-1 text-left">{i === 0 ? "Oggi" : i}</td>
                  <td className="py-1">{formatEur(v)}</td>
                  {series.map((s) => <td key={s.label} className="py-1">{formatEur(s.values[i])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Proiezione del valore del portafoglio" onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" />
                <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">{short(t)}</text>
              </g>
            ))}
            {invested.map((_, i) => (i % Math.ceil(years / 10 || 1) === 0 || i === years) && (
              <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--muted)">{i === 0 ? "oggi" : `${i}a`}</text>
            ))}
            <path d={path(invested)} fill="none" stroke="var(--muted)" strokeWidth="2" strokeDasharray="5 4" />
            {series.map((s, i) => <path key={s.label} d={path(s.values)} fill="none" stroke={COLORS[i]} strokeWidth="2" />)}
            {series.map((s) => (
              <text key={s.label} x={W - R + 6} y={y(s.values[years]) + 4} fontSize="12" fill="var(--foreground)">{s.label}</text>
            ))}
            {hover != null && (
              <>
                <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--muted)" />
                {series.map((s, i) => <circle key={s.label} cx={x(hover)} cy={y(s.values[hover])} r="5" fill={COLORS[i]} stroke="var(--surface)" strokeWidth="2" />)}
              </>
            )}
            {invested.map((_, i) => (
              <rect key={i} x={x(i) - (W - L - R) / Math.max(1, years) / 2} y={T} width={(W - L - R) / Math.max(1, years)} height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} />
            ))}
          </svg>
          {hover != null && (
            <div
              className="pointer-events-none absolute top-2 rounded-lg border border-line bg-surface px-3 py-2 text-[0.9em] shadow-md"
              style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% + 12px), calc(100% - 210px))` }}
            >
              <div className="font-semibold">{hover === 0 ? "Oggi" : `Tra ${hover} ${hover === 1 ? "anno" : "anni"}`}</div>
              {series.map((s, i) => (
                <div key={s.label} className="flex items-center gap-2 tabular-nums">
                  <span className="inline-block h-2 w-2 rounded-sm" style={{ background: COLORS[i] }} />{s.label}: {formatEur(s.values[hover])}
                </div>
              ))}
              <div className="tabular-nums text-muted">Versato: {formatEur(invested[hover])}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
