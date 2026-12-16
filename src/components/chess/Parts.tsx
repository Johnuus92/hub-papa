"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Repeat } from "lucide-react";
import type { Chess, PieceSymbol } from "chess.js";
import { replay } from "@/lib/chess/online";
import { Piece, type LastMove } from "./Board";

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
    <div className="flex min-h-7 items-center">
      {taken.map((t, i) => <Piece key={i} type={t} color={other} className="chess-mini" />)}
      {diff > 0 && <span className="ml-2 text-[0.85em] font-semibold text-muted">+{diff}</span>}
    </div>
  );
}

/** Ultima mossa della posizione (con la torre, se è un arrocco). */
export function lastOf(chess: Chess): LastMove | null {
  const h = chess.history({ verbose: true });
  const m = h[h.length - 1];
  if (!m) return null;
  const rank = m.color === "w" ? "1" : "8";
  const castle = m.flags.includes("k") ? { rookFrom: `h${rank}`, rookTo: `f${rank}` } : m.flags.includes("q") ? { rookFrom: `a${rank}`, rookTo: `d${rank}` } : {};
  return { from: m.from, to: m.to, ...castle };
}

/**
 * Per rivedere la partita: ply = numero di mosse mostrate (null = posizione attuale).
 * Il pezzo scivola solo andando avanti di una mossa; «Rivedi» rifà l'ultima animazione.
 */
export function useReview(moves: string[]) {
  const n = moves.length;
  const [ply, setPly] = useState<number | null>(null);
  const [forward, setForward] = useState(true);
  const [replayKey, setReplayKey] = useState(0);
  const shown = ply === null ? n : Math.min(ply, n);
  const chess = useMemo(() => replay(moves.slice(0, shown)), [moves, shown]);

  const go = (p: number) => {
    const t = Math.max(0, Math.min(n, p));
    setForward(t === shown + 1);
    setPly(t >= n ? null : t);
  };
  const again = () => {
    setForward(true);
    setReplayKey((k) => k + 1);
  };

  // frecce della tastiera
  const ref = useRef({ go, shown, n });
  useEffect(() => {
    ref.current = { go, shown, n };
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const { go, shown, n } = ref.current;
      if (e.key === "ArrowLeft") go(shown - 1);
      else if (e.key === "ArrowRight") go(shown + 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(n);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  return {
    chess,
    shown,
    live: shown === n,
    animate: ply === null ? true : forward,
    replayKey,
    go,
    again,
    toLive: () => go(n),
  };
}
export type Review = ReturnType<typeof useReview>;

/** Comandi per scorrere le mosse e rivedere l'ultima. */
export function ReviewBar({ r, total }: { r: Review; total: number }) {
  return (
    <div className="flex flex-col gap-2" data-tour="scacchi-rivedi">
      <div className="flex items-center gap-1.5">
        <button className="btn-icon h-10 w-10" onClick={() => r.go(0)} disabled={r.shown === 0} aria-label="Inizio partita" title="Inizio (Home)"><ChevronFirst size={19} /></button>
        <button className="btn-icon h-10 w-10" onClick={() => r.go(r.shown - 1)} disabled={r.shown === 0} aria-label="Mossa precedente" title="Indietro (←)"><ChevronLeft size={19} /></button>
        <button className="btn-icon h-10 w-10" onClick={() => r.go(r.shown + 1)} disabled={r.live} aria-label="Mossa successiva" title="Avanti (→)"><ChevronRight size={19} /></button>
        <button className="btn-icon h-10 w-10" onClick={() => r.go(total)} disabled={r.live} aria-label="Posizione attuale" title="Posizione attuale (Fine)"><ChevronLast size={19} /></button>
        <button className="btn ml-auto" onClick={r.again} disabled={r.shown === 0}><Repeat size={16} /> Rivedi la mossa</button>
      </div>
      {!r.live && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-accent/15 px-3 py-2 text-[0.95em]">
          <span>Stai rivedendo la mossa {r.shown} di {total}</span>
          <button className="font-semibold underline" onClick={r.toLive}>Torna alla partita</button>
        </div>
      )}
    </div>
  );
}

/** Elenco delle mosse a coppie: si tocca una mossa per vedere la posizione di quel momento. */
export function MoveList({ moves, shown, onPick }: { moves: string[]; shown: number; onPick: (ply: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("[data-cur]")?.scrollIntoView({ block: "nearest" });
  }, [shown, moves.length]);
  if (!moves.length) return <p className="text-[0.9em] text-muted">Nessuna mossa ancora. Il Bianco muove per primo.</p>;
  const pairs = Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => [moves[2 * i], moves[2 * i + 1]] as const);
  const cell = (m: string | undefined, ply: number) =>
    m ? (
      <button data-cur={ply === shown || undefined} onClick={() => onPick(ply)} className={`rounded px-1.5 text-left hover:bg-hover ${ply === shown ? "bg-primary/20 font-semibold" : ""}`}>{m}</button>
    ) : <span />;
  return (
    <div ref={box} className="max-h-64 overflow-y-auto rounded-xl bg-hover/60 p-2 font-mono text-[0.95em]" aria-label="Mosse">
      <div className="grid grid-cols-[2.5em_1fr_1fr] gap-y-0.5">
        {pairs.map(([w, b], i) => (
          <div key={i} className="contents">
            <span className="text-muted">{i + 1}.</span>
            {cell(w, 2 * i + 1)}
            {cell(b, 2 * i + 2)}
          </div>
        ))}
      </div>
    </div>
  );
}

export const CREDIT = "Pezzi «Gioco» di sadsnake1 (CC BY-NC-SA 4.0)";
