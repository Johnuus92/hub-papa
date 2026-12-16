import { Chess, type Move } from "chess.js";

/**
 * Avversario per gli scacchi, scritto da noi: ricerca alfa-beta con valori dei pezzi e tabelle di posizione,
 * più una piccola ricerca delle catture alla fine (per non lasciare pezzi in presa).
 * Livelli: 1 = principiante (sbaglia apposta), 2 = medio, 3 = forte per un giocatore di casa.
 */
const VAL: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// tabelle dal punto di vista del bianco (riga 0 = ottava traversa)
const PST: Record<string, number[]> = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};

/** Valutazione dal punto di vista di chi deve muovere. */
function evaluate(g: Chess): number {
  let score = 0;
  const board = g.board();
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const idx = p.color === "w" ? r * 8 + c : (7 - r) * 8 + c;
      const v = VAL[p.type] + PST[p.type][idx];
      score += p.color === "w" ? v : -v;
    }
  return g.turn() === "w" ? score : -score;
}

const MATE = 100000;

/** Prima le catture più ricche (vittima grande, attaccante piccolo), poi promozioni e scacchi. */
function order(moves: Move[]): Move[] {
  const k = (m: Move) => (m.captured ? 10 * VAL[m.captured] - VAL[m.piece] : 0) + (m.promotion ? 800 : 0) + (m.san.includes("+") ? 50 : 0);
  return moves.sort((a, b) => k(b) - k(a));
}

function quiesce(g: Chess, alpha: number, beta: number, depth: number): number {
  const stand = evaluate(g);
  if (stand >= beta) return beta;
  if (alpha < stand) alpha = stand;
  if (depth === 0) return alpha;
  for (const m of order(g.moves({ verbose: true }).filter((x) => x.captured || x.promotion))) {
    g.move(m);
    const s = -quiesce(g, -beta, -alpha, depth - 1);
    g.undo();
    if (s >= beta) return beta;
    if (s > alpha) alpha = s;
  }
  return alpha;
}

function search(g: Chess, depth: number, alpha: number, beta: number, ply: number): number {
  if (g.isCheckmate()) return -MATE + ply;
  if (g.isDraw() || g.isStalemate() || g.isThreefoldRepetition()) return 0;
  if (depth === 0) return quiesce(g, alpha, beta, 2);
  for (const m of order(g.moves({ verbose: true }))) {
    g.move(m);
    const s = -search(g, depth - 1, -beta, -alpha, ply + 1);
    g.undo();
    if (s >= beta) return beta;
    if (s > alpha) alpha = s;
  }
  return alpha;
}

export type Level = 1 | 2 | 3;

/** Sceglie la mossa del computer (formato SAN) per la posizione data. */
export function bestMove(fen: string, level: Level): string | null {
  const g = new Chess(fen);
  const moves = order(g.moves({ verbose: true }));
  if (!moves.length) return null;
  const depth = level === 1 ? 1 : level === 2 ? 2 : 3;
  // margine: le mosse entro questo distacco dalla migliore hanno un punteggio esatto, le altre no
  const margin = level === 1 ? 250 : level === 2 ? 15 : 5;
  const scored: { m: Move; s: number }[] = [];
  let best = -Infinity;
  for (const m of moves) {
    g.move(m);
    const s = -search(g, depth - 1, -Infinity, -(best - margin), 1);
    g.undo();
    scored.push({ m, s });
    if (s > best) best = s;
  }
  scored.sort((a, b) => b.s - a.s);
  // solo mosse davvero vicine alla migliore (quelle peggiori restano sul bordo del margine e si escludono)
  const near = scored.filter((x) => x.s > best - margin || x === scored[0]);
  // principiante: spesso non sceglie la mossa migliore; gli altri: un po' di varietà tra mosse quasi uguali
  const pool = level === 1 ? near.slice(0, 6) : near;
  return pool[Math.floor(Math.random() * pool.length)].m.san;
}
