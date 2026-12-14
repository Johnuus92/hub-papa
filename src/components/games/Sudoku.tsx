"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eraser, Lightbulb, Timer } from "lucide-react";
import { dayNumber, pointsByTime } from "@/lib/games/daily";
import { PEERS, sudokuOfDay } from "@/lib/games/sudoku";
import { fmtTime, nowMs, useElapsed, useGame } from "@/lib/games/useGame";
import GameShell from "./GameShell";

interface P {
  grid: number[];
  startedAt: number;
  hints: number;
}

export default function Sudoku() {
  const { day, progress, save, result, finish } = useGame<P>("sudoku", () => ({ grid: [], startedAt: 0, hints: 0 }));
  const sdk = useMemo(() => (day ? sudokuOfDay(day) : null), [day]);
  const [sel, setSel] = useState<number | null>(null);
  const grid = useMemo(() => (progress?.grid.length === 81 ? progress.grid : sdk?.puzzle ?? []), [progress, sdk]);
  const over = !!result;
  const elapsed = useElapsed(progress?.startedAt || null, over);

  const set = useCallback(
    (i: number, v: number, hint = false) => {
      if (!sdk || !progress || over || sdk.puzzle[i]) return;
      const g = [...grid];
      g[i] = v;
      const p: P = { grid: g, startedAt: progress.startedAt || nowMs(), hints: progress.hints + (hint ? 1 : 0) };
      save(p);
      if (g.every((x, k) => x === sdk.solution[k])) {
        const secs = Math.round((nowMs() - p.startedAt) / 1000);
        finish({
          points: pointsByTime(secs, p.hints, sdk.par),
          solved: true,
          attempts: null,
          seconds: secs,
          share: `Sudoku n° ${dayNumber(day)} (${sdk.level}) · risolto in ${fmtTime(secs)}${p.hints ? ` con ${p.hints} aiut${p.hints === 1 ? "o" : "i"}` : ""} 🔢`,
        });
      }
    },
    [sdk, progress, over, grid, save, finish, day],
  );

  // il cronometro parte alla prima apertura
  useEffect(() => {
    if (progress && !progress.startedAt && sdk && !over) save({ grid: sdk.puzzle, startedAt: nowMs(), hints: 0 });
  }, [progress, sdk, over, save]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sel == null || (e.target as HTMLElement)?.closest?.("input,textarea,[role=dialog]")) return;
      if (/^[1-9]$/.test(e.key)) set(sel, Number(e.key));
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") set(sel, 0);
      else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0;
        setSel((s) => (s == null ? 0 : (s + d + 81) % 81));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel, set]);

  if (!sdk) return <div className="page" />;
  const conflict = (i: number) => grid[i] > 0 && PEERS[i].some((p) => grid[p] === grid[i]);
  const selVal = sel != null ? grid[sel] : 0;
  const counts = Array.from({ length: 10 }, (_, v) => grid.filter((x) => x === v).length);

  return (
    <GameShell
      game="sudoku"
      day={day}
      result={result}
      extra={<div className="rounded-full bg-hover px-4 py-1.5 text-[1.1em] font-semibold tabular-nums" aria-label="Tempo"><Timer size={16} className="mr-1.5 inline align-[-2px]" />{fmtTime(result?.seconds ?? elapsed)} · {sdk.level}</div>}
      aside={
        <section className="card text-[0.92em]">
          <h2 className="mb-2 font-semibold">Come si gioca</h2>
          <p>Ogni riga, colonna e riquadro 3×3 deve contenere i numeri da 1 a 9 senza ripetizioni. Clicca una casella e scegli il numero (anche dalla tastiera).</p>
          <p className="mt-2 text-muted">Punti in base al tempo (riferimento {fmtTime(sdk.par)}); ogni aiuto toglie un punto. Facile a inizio settimana, difficile nel weekend.</p>
        </section>
      }
    >
      <div className="mx-auto flex max-w-xl flex-col items-center gap-5">
        <div className="grid aspect-square w-full max-w-[540px] grid-cols-9 overflow-hidden rounded-2xl border-2 border-foreground bg-field" role="grid" aria-label="Sudoku">
          {grid.map((v, i) => {
            const r = Math.floor(i / 9);
            const c = i % 9;
            const given = sdk.puzzle[i] > 0;
            const related = sel != null && (PEERS[sel].includes(i) || sel === i);
            const same = selVal > 0 && v === selVal;
            return (
              <button
                key={i}
                role="gridcell"
                onClick={() => setSel(i)}
                aria-label={`Riga ${r + 1}, colonna ${c + 1}: ${v || "vuota"}`}
                className={`flex items-center justify-center text-[clamp(1.1rem,3.2vw,1.8rem)] tabular-nums ${c % 3 === 2 && c < 8 ? "border-r-2 border-r-foreground" : "border-r border-r-line"} ${r % 3 === 2 && r < 8 ? "border-b-2 border-b-foreground" : "border-b border-b-line"} ${sel === i ? "bg-primary/25" : same ? "bg-primary/15" : related ? "bg-hover" : ""} ${given ? "font-bold" : conflict(i) ? "font-semibold text-critical" : "font-medium text-primary"}`}
              >
                {v || ""}
              </button>
            );
          })}
        </div>
        <div className="grid w-full max-w-[540px] grid-cols-9 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button key={n} className="flex h-14 flex-col items-center justify-center rounded-xl bg-hover text-[1.4em] font-semibold disabled:opacity-30" disabled={over || counts[n] >= 9} onClick={() => sel != null && set(sel, n)}>
              {n}
              <span className="text-[0.45em] font-normal text-muted">{Math.max(0, 9 - counts[n])}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button className="btn" disabled={over || sel == null} onClick={() => sel != null && set(sel, 0)}><Eraser size={16} /> Cancella</button>
          <button className="btn" disabled={over || sel == null || sdk.puzzle[sel] > 0} onClick={() => sel != null && set(sel, sdk.solution[sel], true)} title="Mette il numero giusto nella casella scelta (−1 punto)"><Lightbulb size={16} /> Aiuto</button>
        </div>
      </div>
    </GameShell>
  );
}
