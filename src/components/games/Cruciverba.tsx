"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Lightbulb, Timer } from "lucide-react";
import { dayNumber, pointsByTime } from "@/lib/games/daily";
import { crosswordOfDay, entryCells, type Entry } from "@/lib/games/cruciverba";
import { fmtTime, nowMs, useElapsed, useGame } from "@/lib/games/useGame";
import GameShell from "./GameShell";

interface P {
  letters: Record<number, string>;
  startedAt: number;
  hints: number;
}

export default function Cruciverba() {
  const { day, progress, save, result, finish } = useGame<P>("cruciverba", () => ({ letters: {}, startedAt: 0, hints: 0 }));
  const cw = useMemo(() => (day ? crosswordOfDay(day) : null), [day]);
  const [active, setActive] = useState<{ cell: number; dir: Entry["dir"] } | null>(null);
  const over = !!result;
  const elapsed = useElapsed(progress?.startedAt || null, over);
  const letters = useMemo(() => progress?.letters ?? {}, [progress]);

  useEffect(() => {
    if (progress && !progress.startedAt && cw && !over) save({ letters: {}, startedAt: nowMs(), hints: 0 });
  }, [progress, cw, over, save]);

  const entryAt = useCallback(
    (cell: number, dir: Entry["dir"]) => cw?.entries.find((e) => e.dir === dir && entryCells(cw, e).includes(cell)) ?? null,
    [cw],
  );
  const current = active && cw ? entryAt(active.cell, active.dir) ?? entryAt(active.cell, active.dir === "orizzontale" ? "verticale" : "orizzontale") : null;
  const currentCells = useMemo(() => (current && cw ? entryCells(cw, current) : []), [current, cw]);

  const write = useCallback(
    (patch: Record<number, string>, hint = false) => {
      if (!cw || !progress || over) return;
      const next = { ...letters, ...patch };
      for (const k of Object.keys(next)) if (!next[Number(k)]) delete next[Number(k)];
      const p: P = { letters: next, startedAt: progress.startedAt || nowMs(), hints: progress.hints + (hint ? 1 : 0) };
      save(p);
      const done = cw.cells.every((c, i) => c == null || next[i] === c);
      if (done) {
        const secs = Math.round((nowMs() - p.startedAt) / 1000);
        finish({
          points: pointsByTime(secs, p.hints, cw.par),
          solved: true,
          attempts: null,
          seconds: secs,
          share: `Cruciverba del giorno n° ${dayNumber(day)} · completato in ${fmtTime(secs)}${p.hints ? ` con ${p.hints} aiut${p.hints === 1 ? "o" : "i"}` : ""} ✏️`,
        });
      }
    },
    [cw, progress, over, letters, save, finish, day],
  );

  const move = useCallback(
    (step: number) => {
      if (!current || !active) return;
      const idx = currentCells.indexOf(active.cell);
      const next = currentCells[idx + step];
      if (next != null) setActive({ cell: next, dir: current.dir });
    },
    [current, active, currentCells],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!active || !cw || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.("input,textarea,[role=dialog]")) return;
      if (/^[a-zA-Z]$/.test(e.key)) {
        write({ [active.cell]: e.key.toUpperCase() });
        move(1);
      } else if (e.key === "Backspace") {
        if (letters[active.cell]) write({ [active.cell]: "" });
        else move(-1);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const d = { ArrowUp: -cw.cols, ArrowDown: cw.cols, ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0;
        let n = active.cell + d;
        while (n >= 0 && n < cw.cells.length && cw.cells[n] == null) n += d;
        if (n >= 0 && n < cw.cells.length) setActive({ cell: n, dir: e.key === "ArrowUp" || e.key === "ArrowDown" ? "verticale" : "orizzontale" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, cw, letters, write, move]);

  if (!cw) return <div className="page" />;

  const click = (i: number) => {
    if (cw.cells[i] == null) return;
    if (active?.cell === i) setActive({ cell: i, dir: active.dir === "orizzontale" ? "verticale" : "orizzontale" });
    else setActive({ cell: i, dir: entryAt(i, active?.dir ?? "orizzontale") ? active?.dir ?? "orizzontale" : active?.dir === "verticale" ? "orizzontale" : "verticale" });
  };
  const solvedEntry = (e: Entry) => entryCells(cw, e).every((c) => letters[c] === cw.cells[c]);
  const cellPx = `min(2.8rem, calc((100vw - 3rem) / ${cw.cols}), calc(64vh / ${cw.rows}))`;

  return (
    <GameShell
      game="cruciverba"
      day={day}
      result={result}
      extra={<div className="rounded-full bg-hover px-4 py-1.5 text-[1.1em] font-semibold tabular-nums"><Timer size={16} className="mr-1.5 inline align-[-2px]" />{fmtTime(result?.seconds ?? elapsed)}</div>}
      aside={
        <section className="card text-[0.92em]">
          <h2 className="mb-2 font-semibold">Definizioni</h2>
          {(["orizzontale", "verticale"] as const).map((dir) => (
            <div key={dir} className="mb-3">
              <div className="mb-1 text-[0.8em] font-semibold uppercase tracking-wide text-muted">{dir === "orizzontale" ? "Orizzontali" : "Verticali"}</div>
              <ul className="flex flex-col gap-0.5">
                {cw.entries.filter((e) => e.dir === dir).map((e) => (
                  <li key={`${e.num}${dir}`}>
                    <button
                      onClick={() => setActive({ cell: e.row * cw.cols + e.col, dir })}
                      className={`w-full rounded-lg px-2 py-1 text-left ${current === e ? "bg-primary/15 font-medium" : "hover:bg-hover"} ${solvedEntry(e) ? "text-muted line-through" : ""}`}
                    >
                      <b>{e.num}.</b> {e.clue} <span className="text-muted">({e.answer.length})</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-muted">Punti in base al tempo (riferimento {fmtTime(cw.par)}); ogni lettera rivelata toglie un punto.</p>
        </section>
      }
    >
      <div className="flex flex-col items-center gap-4">
        {current && (
          <div className="w-full max-w-2xl rounded-2xl bg-surface px-4 py-3 text-[1.1em]">
            <b>{current.num} {current.dir === "orizzontale" ? "orizzontale" : "verticale"}:</b> {current.clue}
          </div>
        )}
        <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${cw.cols}, ${cellPx})` }} role="grid" aria-label="Cruciverba">
          {cw.cells.map((c, i) => {
            if (c == null) return <div key={i} style={{ height: cellPx }} />;
            const on = active?.cell === i;
            const inWord = currentCells.includes(i);
            return (
              <button
                key={i}
                onClick={() => click(i)}
                role="gridcell"
                aria-label={`Casella ${cw.numbers[i] ?? ""} ${letters[i] ?? "vuota"}`}
                className={`relative flex items-center justify-center rounded-md border-2 text-[1.35em] font-bold uppercase ${on ? "border-primary bg-primary/25" : inWord ? "border-primary/50 bg-primary/10" : "border-foreground/70 bg-field"}`}
                style={{ height: cellPx }}
              >
                {cw.numbers[i] && <span className="absolute top-0.5 left-1 text-[0.45em] font-semibold leading-none">{cw.numbers[i]}</span>}
                <span>{over ? c : letters[i] ?? ""}</span>
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <button className="btn" disabled={over || !active} onClick={() => active && write({ [active.cell]: cw.cells[active.cell]! }, true)}>
            <Lightbulb size={16} /> Rivela lettera
          </button>
        </div>
        <p className="text-[0.9em] text-muted">Clicca una casella e scrivi con la tastiera. Clicca di nuovo per cambiare direzione.</p>
      </div>
    </GameShell>
  );
}
