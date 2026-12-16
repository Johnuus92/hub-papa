"use client";

import { useEffect, useRef } from "react";
import type { Chess, PieceSymbol } from "chess.js";
import { Piece } from "./Board";

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const FULL: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };

/** Pezzi mangiati a un colore e vantaggio di materiale dell'altro. */
export function Captured({ chess, color }: { chess: Chess; color: "w" | "b" }) {
  const left: Record<string, number> = {};
  let mine = 0;
  let theirs = 0;
  for (const row of chess.board())
    for (const p of row) {
      if (!p) continue;
      if (p.color !== color) left[p.type] = (left[p.type] ?? 0) + 1;
      if (p.color === color) mine += VALUE[p.type];
      else theirs += VALUE[p.type];
    }
  const other = color === "w" ? "b" : "w";
  const taken = (["q", "r", "b", "n", "p"] as PieceSymbol[]).flatMap((t) => Array(Math.max(0, FULL[t] - (left[t] ?? 0))).fill(t) as PieceSymbol[]);
  const diff = mine - theirs;
  return (
    <div className="flex min-h-6 items-center gap-0.5 text-[1.25em] leading-none">
      {taken.map((t, i) => <Piece key={i} type={t} color={other} className="chess-mini" />)}
      {diff > 0 && <span className="ml-1.5 text-[0.7em] font-semibold text-muted">+{diff}</span>}
    </div>
  );
}

/** Elenco delle mosse a coppie, con l'ultima in evidenza. */
export function MoveList({ moves }: { moves: string[] }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [moves.length]);
  if (!moves.length) return <p className="text-[0.9em] text-muted">Nessuna mossa ancora. Il Bianco muove per primo.</p>;
  const pairs = Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => [moves[2 * i], moves[2 * i + 1]] as const);
  return (
    <div className="max-h-64 overflow-y-auto rounded-xl bg-hover/60 p-2 font-mono text-[0.95em]" aria-label="Mosse">
      <div className="grid grid-cols-[2.5em_1fr_1fr] gap-y-0.5">
        {pairs.map(([w, b], i) => (
          <div key={i} className="contents">
            <span className="text-muted">{i + 1}.</span>
            <span className={`rounded px-1.5 ${2 * i === moves.length - 1 ? "bg-primary/20 font-semibold" : ""}`}>{w}</span>
            <span className={`rounded px-1.5 ${2 * i + 1 === moves.length - 1 ? "bg-primary/20 font-semibold" : ""}`}>{b ?? ""}</span>
          </div>
        ))}
      </div>
      <div ref={end} />
    </div>
  );
}

export function lastOf(chess: Chess) {
  const h = chess.history({ verbose: true });
  const m = h[h.length - 1];
  return m ? { from: m.from as string, to: m.to as string } : null;
}
