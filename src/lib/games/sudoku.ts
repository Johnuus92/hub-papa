import { rng, shuffle } from "./daily";

export type Level = "facile" | "medio" | "difficile";
export interface Sudoku {
  puzzle: number[]; // 81 celle, 0 = vuota
  solution: number[];
  level: Level;
  par: number; // tempo di riferimento in secondi
}

const peers = (i: number) => {
  const r = Math.floor(i / 9);
  const c = i % 9;
  const out: number[] = [];
  for (let k = 0; k < 9; k++) out.push(r * 9 + k, k * 9 + c);
  const br = r - (r % 3);
  const bc = c - (c % 3);
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) out.push((br + a) * 9 + bc + b);
  return out.filter((x) => x !== i);
};
export const PEERS = Array.from({ length: 81 }, (_, i) => peers(i));

const canPlace = (g: number[], i: number, v: number) => PEERS[i].every((p) => g[p] !== v);

function fill(g: number[], rand: () => number): boolean {
  const i = g.indexOf(0);
  if (i < 0) return true;
  for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rand)) {
    if (canPlace(g, i, v)) {
      g[i] = v;
      if (fill(g, rand)) return true;
      g[i] = 0;
    }
  }
  return false;
}

/** Conta le soluzioni (si ferma a `limit`). Sceglie la cella con meno candidati. */
function count(g: number[], limit = 2): number {
  let best = -1;
  let bestCands: number[] = [];
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    const c: number[] = [];
    for (let v = 1; v <= 9; v++) if (canPlace(g, i, v)) c.push(v);
    if (c.length === 0) return 0;
    if (best < 0 || c.length < bestCands.length) {
      best = i;
      bestCands = c;
      if (c.length === 1) break;
    }
  }
  if (best < 0) return 1;
  let n = 0;
  for (const v of bestCands) {
    g[best] = v;
    n += count(g, limit - n);
    g[best] = 0;
    if (n >= limit) break;
  }
  return n;
}

/** Livello in base al giorno della settimana: facile lun-mar, medio mer-gio, difficile ven-dom. */
export function levelFor(day: string): Level {
  const wd = new Date(day + "T12:00:00Z").getUTCDay();
  return wd === 1 || wd === 2 ? "facile" : wd === 3 || wd === 4 ? "medio" : "difficile";
}

const GIVENS: Record<Level, number> = { facile: 40, medio: 32, difficile: 26 };
const PAR: Record<Level, number> = { facile: 480, medio: 840, difficile: 1380 };

export function sudokuOfDay(day: string): Sudoku {
  const rand = rng(`sudoku:${day}`);
  const solution = Array(81).fill(0);
  fill(solution, rand);
  const level = levelFor(day);
  const puzzle = [...solution];
  let filled = 81;
  for (const i of shuffle([...Array(81).keys()], rand)) {
    if (filled <= GIVENS[level]) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (count([...puzzle]) !== 1) puzzle[i] = keep;
    else filled--;
  }
  return { puzzle, solution, level, par: PAR[level] };
}
