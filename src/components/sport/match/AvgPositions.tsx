"use client";

import { useEffect, useRef, useState } from "react";
import type { MatchDetail, MatchLineup, MatchPlayer } from "@/lib/sport";
import { sofaAvgPositions, sofaHeatmap, type AvgPos } from "@/lib/sofascore";
import { Crest } from "../MatchRow";
import { Rating } from "./bits";
import { sideColors } from "./Momentum";

type Side = "home" | "away";

/** Scala della heatmap: trasparente → verde → giallo → rosso. */
function heatColor(v: number): [number, number, number, number] {
  const stops: [number, number, number, number, number][] = [
    [0, 34, 197, 94, 0],
    [0.25, 34, 197, 94, 0.55],
    [0.55, 234, 179, 8, 0.75],
    [1, 220, 38, 38, 0.9],
  ];
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]];
    if (v <= b[0]) {
      const t = (v - a[0]) / (b[0] - a[0] || 1);
      return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t, a[4] + (b[4] - a[4]) * t];
    }
  }
  const l = stops[stops.length - 1];
  return [l[1], l[2], l[3], l[4]];
}

/** Disegna la densità dei tocchi su un campo verticale (porta propria in basso). */
function Heat({ points }: { points: { x: number; y: number }[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const W = 68,
      H = 105;
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    if (!g) return;
    const grid = new Float32Array(W * H);
    const R = 6;
    for (const p of points) {
      // y di Sofascore va dalla destra alla sinistra di chi attacca: si ribalta per non vedere il campo a specchio
      const cx = (1 - p.y / 100) * W,
        cy = H - (p.x / 100) * H;
      for (let y = Math.max(0, Math.floor(cy - R * 2)); y < Math.min(H, cy + R * 2); y++)
        for (let x = Math.max(0, Math.floor(cx - R * 2)); x < Math.min(W, cx + R * 2); x++) {
          const d2 = (x - cx) ** 2 + (y - cy) ** 2;
          grid[y * W + x] += Math.exp(-d2 / (2 * R * R));
        }
    }
    let max = 0;
    for (const v of grid) max = Math.max(max, v);
    const img = g.createImageData(W, H);
    for (let i = 0; i < grid.length; i++) {
      const [r, gg, b, a] = heatColor(max ? grid[i] / max : 0);
      img.data.set([r, gg, b, a * 255], i * 4);
    }
    g.putImageData(img, 0, 0);
  }, [points]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" style={{ imageRendering: "auto", filter: "blur(2px)" }} aria-hidden />;
}

function VerticalPitch({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative w-full overflow-hidden rounded-xl" style={{ aspectRatio: "68 / 105", background: "repeating-linear-gradient(0deg,#2f8a4c 0 10%,#2a8046 10% 20%)" }}>
      <svg viewBox="0 0 68 105" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        <g fill="none" stroke="rgba(255,255,255,.55)" strokeWidth=".35">
          <rect x="1" y="1" width="66" height="103" />
          <line x1="1" y1="52.5" x2="67" y2="52.5" />
          <circle cx="34" cy="52.5" r="9.15" />
          <rect x="13.85" y="1" width="40.3" height="16.5" />
          <rect x="13.85" y="87.5" width="40.3" height="16.5" />
          <rect x="24.85" y="1" width="18.3" height="5.5" />
          <rect x="24.85" y="98.5" width="18.3" height="5.5" />
        </g>
      </svg>
      {children}
    </div>
  );
}

function TeamAvg({ m, side, list, color, showSubs, showHeat, sofaId, onPick }: { m: MatchDetail; side: Side; list: AvgPos[]; color: string; showSubs: boolean; showHeat: boolean; sofaId: number; onPick: (p: MatchPlayer, side: Side) => void }) {
  const lineup = m.lineups.find((l) => l.side === side) as MatchLineup | undefined;
  const all = [...(lineup?.starters ?? []), ...(lineup?.bench ?? [])];
  const byId = new Map(all.map((p) => [p.id, p]));
  const shown = list.filter((p) => showSubs || !p.sub);
  const ids = shown.map((p) => p.id).join(",");
  const [heat, setHeat] = useState<{ key: string; pts: { x: number; y: number }[] } | null>(null);

  useEffect(() => {
    if (!showHeat || !ids) return;
    let dead = false;
    Promise.all(ids.split(",").map((id) => sofaHeatmap(sofaId, id).catch(() => [])))
      .then((r) => !dead && setHeat({ key: ids, pts: r.flat() }))
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [showHeat, ids, sofaId]);

  const team = side === "home" ? m.home : m.away;
  const ready = heat?.key === ids;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-2 font-semibold">
        <Crest src={team.logo} name={team.name} />
        <span className="truncate">{team.name}</span>
        {lineup?.formation && <span className="rounded-md bg-hover px-2 text-[0.85em] font-medium">{lineup.formation}</span>}
      </div>
      <VerticalPitch>
        {showHeat && ready && <Heat points={heat.pts} />}
        {shown.map((p) => {
          const lp = byId.get(p.id);
          return (
            <button
              key={p.id}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-white focus-visible:outline-none"
              style={{ left: `${100 - p.y}%`, top: `${100 - p.x}%` }}
              title={p.name}
              onClick={() => lp && onPick(lp, side)}
            >
              <span className="relative">
                <span className="flex h-7 w-7 items-center justify-center rounded-full text-[0.75em] font-bold shadow" style={{ background: color, boxShadow: "0 0 0 2px rgba(255,255,255,.9)", opacity: p.sub ? 0.8 : 1 }}>
                  {p.jersey ?? lp?.jersey ?? ""}
                </span>
                {lp?.rating !== undefined && (
                  <span className="absolute -right-4 -top-2">
                    <Rating r={lp.rating} small />
                  </span>
                )}
              </span>
              <span className="mt-0.5 max-w-[5rem] truncate rounded bg-black/35 px-1 text-[0.7em] font-semibold leading-tight">{p.short}</span>
            </button>
          );
        })}
      </VerticalPitch>
      {showHeat && !ready && <p className="text-[0.8em] text-muted">Carico la heatmap…</p>}
      {lineup?.coach && (
        <p className="text-[0.85em] text-muted">
          Allenatore: <span className="font-medium text-foreground">{lineup.coach}</span>
        </p>
      )}
    </div>
  );
}

/** Posizioni medie (e heatmap facoltativa) di entrambe le squadre, ognuna che attacca verso l'alto. */
export default function AvgPositions({ m, onPick }: { m: MatchDetail; onPick: (p: MatchPlayer, side: Side) => void }) {
  const [data, setData] = useState<{ home: AvgPos[]; away: AvgPos[] } | null>(null);
  const [err, setErr] = useState("");
  const [subs, setSubs] = useState(false);
  const [heat, setHeatOn] = useState(false);
  const sofaId = m.sofaId!;
  const cols = sideColors(m);

  useEffect(() => {
    let dead = false;
    sofaAvgPositions(sofaId)
      .then((d) => !dead && (d.home.length + d.away.length ? setData(d) : setErr("Posizioni medie non disponibili per questa partita.")))
      .catch(() => !dead && setErr("Posizioni medie non disponibili per questa partita."));
    return () => {
      dead = true;
    };
  }, [sofaId]);

  return (
    <section className="card p-3">
      <div className="mb-3 flex flex-wrap items-center gap-4 px-1 text-[0.9em]">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={subs} onChange={(e) => setSubs(e.target.checked)} /> Mostra i sostituti
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={heat} onChange={(e) => setHeatOn(e.target.checked)} /> Mostra la heatmap
        </label>
      </div>
      {err && <p className="px-1 text-muted">{err}</p>}
      {!err && !data && <p className="px-1 text-muted">Carico le posizioni medie…</p>}
      {data && (
        <div className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-2">
          <TeamAvg m={m} side="home" list={data.home} color={cols.home} showSubs={subs} showHeat={heat} sofaId={sofaId} onPick={onPick} />
          <TeamAvg m={m} side="away" list={data.away} color={cols.away} showSubs={subs} showHeat={heat} sofaId={sofaId} onPick={onPick} />
        </div>
      )}
      <p className="mt-3 px-1 text-[0.8em] text-muted">Dati di posizione e tocchi di Sofascore. Ogni squadra attacca verso l&apos;alto.</p>
    </section>
  );
}
