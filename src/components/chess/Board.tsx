"use client";

import { useMemo, useState } from "react";
import { Chess, type Square, type PieceSymbol, type Move } from "chess.js";

const FILES = "abcdefgh";
export const PIECE_NAME: Record<PieceSymbol, string> = { k: "Re", q: "Donna", r: "Torre", b: "Alfiere", n: "Cavallo", p: "Pedone" };

/** Ultima mossa da evidenziare e animare (con la torre, se era un arrocco). */
export interface LastMove {
  from: string;
  to: string;
  rookFrom?: string;
  rookTo?: string;
}

interface Props {
  fen: string;
  /** chi guarda dal basso */
  orientation: "w" | "b";
  /** colore che può muovere adesso (null = scacchiera ferma) */
  movable: "w" | "b" | null;
  lastMove?: LastMove | null;
  /** fa scivolare il pezzo dell'ultima mossa dalla casa di partenza */
  animate?: boolean;
  /** cambia per far ripartire l'animazione («Rivedi la mossa») */
  replayKey?: number;
  /** la posizione mostrata è del passato (si sta rivedendo la partita) */
  review?: boolean;
  onMove: (m: { from: string; to: string; promotion?: string }) => void;
}

/** Pezzi «Gioco» di sadsnake1 (CC BY-NC-SA 4.0), dalla raccolta di lichess. */
export function Piece({ type, color, className = "", style }: { type: PieceSymbol; color: "w" | "b"; className?: string; style?: React.CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element -- SVG piccoli e fissi, niente ottimizzazione
  return <img src={`/pieces/${color}${type.toUpperCase()}.svg`} alt="" draggable={false} className={`chess-piece ${className}`} style={style} />;
}

export default function Board({ fen, orientation, movable, lastMove, animate = true, replayKey = 0, review = false, onMove }: Props) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [sel, setSel] = useState<{ fen: string; sq: Square } | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const selected = sel && sel.fen === fen && movable ? sel.sq : null;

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
  // posizione sullo schermo di una casa (colonna, riga)
  const pos = (sq: string) => [cols.indexOf(sq[0]), rows.indexOf(Number(sq[1]))] as const;
  const slide = (from: string, to: string): React.CSSProperties => {
    const [fx, fy] = pos(from);
    const [tx, ty] = pos(to);
    return { "--dx": `${(fx - tx) * 100}%`, "--dy": `${(fy - ty) * 100}%` } as React.CSSProperties;
  };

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
    <div className={`chess-board relative aspect-square w-full select-none ${review ? "chess-review" : ""}`} role="grid" aria-label="Scacchiera">
      <div className="grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[inherit]">
        {rows.map((r, ri) =>
          cols.map((f, ci) => {
            const sq = `${f}${r}` as Square;
            const p = chess.get(sq);
            const dark = (FILES.indexOf(f) + r) % 2 === 0;
            const isFrom = lastMove?.from === sq;
            const isTo = lastMove?.to === sq;
            const target = targets.get(sq);
            const moving = animate && lastMove && (isTo ? slide(lastMove.from, sq) : lastMove.rookTo === sq && lastMove.rookFrom ? slide(lastMove.rookFrom, sq) : null);
            return (
              <button
                key={sq}
                type="button"
                data-sq={sq}
                onClick={() => click(sq)}
                aria-label={`${sq}${p ? ` ${PIECE_NAME[p.type]} ${p.color === "w" ? "bianco" : "nero"}` : ""}`}
                className={`chess-sq relative ${dark ? "chess-dark" : "chess-light"} ${isFrom ? "chess-from" : ""} ${isTo ? "chess-to" : ""} ${selected === sq ? "chess-sel" : ""} ${checkSq === sq ? "chess-check" : ""} ${moving ? "z-10" : ""}`}
              >
                {ci === 0 && <span className="chess-coord left-[4%] top-[2%]">{r}</span>}
                {ri === 7 && <span className="chess-coord bottom-[1%] right-[5%]">{f}</span>}
                {isFrom && animate && <span key={`g${replayKey}-${fen}`} className="chess-ghost" aria-hidden />}
                {p && <Piece key={moving ? `m${replayKey}-${fen}` : "s"} type={p.type} color={p.color} className={moving ? "chess-slide" : ""} style={moving || undefined} />}
                {target && <span className={target.captured ? "chess-capture" : "chess-dot"} aria-hidden />}
              </button>
            );
          }),
        )}
      </div>
      {promo && (
        <div className="absolute inset-0 z-20 flex items-center justify-center rounded-[inherit] bg-black/45 backdrop-blur-[2px]" role="dialog" aria-label="Promozione">
          <div className="card flex flex-col items-center gap-3 shadow-xl">
            <div className="font-semibold">Il pedone diventa…</div>
            <div className="flex gap-2">
              {(["q", "r", "b", "n"] as PieceSymbol[]).map((t) => (
                <button
                  key={t}
                  className="flex h-20 w-20 items-center justify-center rounded-xl bg-hover p-1 hover:brightness-95"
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
