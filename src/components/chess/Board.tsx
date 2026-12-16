"use client";

import { useMemo, useState } from "react";
import { Chess, type Square, type PieceSymbol, type Move } from "chess.js";

const FILES = "abcdefgh";
// stesso disegno pieno per i due colori: il colore lo dà il CSS; ︎ evita la versione emoji
const GLYPH: Record<PieceSymbol, string> = { k: "♚︎", q: "♛︎", r: "♜︎", b: "♝︎", n: "♞︎", p: "♟︎" };
export const PIECE_NAME: Record<PieceSymbol, string> = { k: "Re", q: "Donna", r: "Torre", b: "Alfiere", n: "Cavallo", p: "Pedone" };

interface Props {
  fen: string;
  /** chi guarda dal basso */
  orientation: "w" | "b";
  /** colore che può muovere adesso (null = scacchiera ferma) */
  movable: "w" | "b" | null;
  lastMove?: { from: string; to: string } | null;
  onMove: (m: { from: string; to: string; promotion?: string }) => void;
}

export function Piece({ type, color, className = "" }: { type: PieceSymbol; color: "w" | "b"; className?: string }) {
  return <span className={`chess-piece ${color === "w" ? "chess-w" : "chess-b"} ${className}`}>{GLYPH[type]}</span>;
}

export default function Board({ fen, orientation, movable, lastMove, onMove }: Props) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [sel, setSel] = useState<{ fen: string; sq: Square } | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const selected = sel && sel.fen === fen ? sel.sq : null;

  const targets = useMemo(() => {
    if (!selected) return new Map<string, Move>();
    return new Map(chess.moves({ square: selected, verbose: true }).map((m) => [m.to as string, m]));
  }, [chess, selected]);

  const checkSq = useMemo(() => {
    if (!chess.inCheck()) return null;
    for (const row of chess.board()) for (const p of row) if (p && p.type === "k" && p.color === chess.turn()) return p.square;
    return null;
  }, [chess]);

  const rows = orientation === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const cols = orientation === "w" ? [...FILES] : [...FILES].reverse();

  const click = (sq: Square) => {
    if (!movable) return;
    const piece = chess.get(sq);
    if (selected && targets.has(sq)) {
      const m = targets.get(sq)!;
      if (m.promotion) setPromo({ from: selected, to: sq });
      else onMove({ from: selected, to: sq });
      setSel(null);
      return;
    }
    if (piece && piece.color === movable && chess.turn() === movable) setSel(selected === sq ? null : { fen, sq });
    else setSel(null);
  };

  return (
    <div className="chess-board relative aspect-square w-full select-none" role="grid" aria-label="Scacchiera">
      <div className="grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl">
        {rows.map((r, ri) =>
          cols.map((f, ci) => {
            const sq = `${f}${r}` as Square;
            const p = chess.get(sq);
            const dark = (FILES.indexOf(f) + r) % 2 === 0;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const target = targets.get(sq);
            return (
              <button
                key={sq}
                type="button"
                data-sq={sq}
                onClick={() => click(sq)}
                aria-label={`${sq}${p ? ` ${PIECE_NAME[p.type]} ${p.color === "w" ? "bianco" : "nero"}` : ""}`}
                className={`chess-sq relative flex items-center justify-center ${dark ? "chess-dark" : "chess-light"} ${isLast ? "chess-last" : ""} ${selected === sq ? "chess-sel" : ""} ${checkSq === sq ? "chess-check" : ""}`}
              >
                {ci === 0 && <span className="chess-coord left-1 top-0.5">{r}</span>}
                {ri === 7 && <span className="chess-coord bottom-0.5 right-1">{f}</span>}
                {p && <Piece type={p.type} color={p.color} />}
                {target && <span className={target.captured ? "chess-capture" : "chess-dot"} aria-hidden />}
              </button>
            );
          }),
        )}
      </div>
      {promo && (
        <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 backdrop-blur-[2px]" role="dialog" aria-label="Promozione">
          <div className="card flex flex-col items-center gap-3 shadow-xl">
            <div className="font-semibold">Il pedone diventa…</div>
            <div className="flex gap-2">
              {(["q", "r", "b", "n"] as PieceSymbol[]).map((t) => (
                <button
                  key={t}
                  className="chess-promo flex h-16 w-16 items-center justify-center rounded-xl bg-hover text-[2.6em] hover:brightness-95"
                  aria-label={PIECE_NAME[t]}
                  onClick={() => {
                    onMove({ ...promo, promotion: t });
                    setPromo(null);
                  }}
                >
                  <Piece type={t} color={chess.turn()} />
                </button>
              ))}
            </div>
            <button className="text-[0.9em] text-muted underline" onClick={() => setPromo(null)}>Annulla</button>
          </div>
        </div>
      )}
    </div>
  );
}
