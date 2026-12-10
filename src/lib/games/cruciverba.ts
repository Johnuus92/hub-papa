import { rng, shuffle } from "./daily";
import { DEFINIZIONI } from "./definizioni";
import { DEFINIZIONI_DIFFICILI } from "./definizioni-difficili";

/** Dal 11 dicembre 2026 definizioni più difficili, schema più grande e più parole verso il weekend. */
const HARD_FROM = "2026-12-11";
const WORDS_BY_WEEKDAY = [16, 10, 11, 12, 13, 14, 15]; // domenica … sabato

export interface Entry {
  num: number;
  dir: "orizzontale" | "verticale";
  row: number;
  col: number;
  answer: string;
  clue: string;
}
export interface Crossword {
  rows: number;
  cols: number;
  cells: (string | null)[]; // lettera della soluzione o null (casella nera)
  numbers: (number | null)[];
  entries: Entry[];
  par: number;
}

interface Placed {
  word: string;
  clue: string;
  r: number;
  c: number;
  across: boolean;
}


/** Genera un cruciverba "a incrocio" dalle parole del giorno (stesso giorno = stesso schema per tutti). */
export function crosswordOfDay(day: string): Crossword {
  const rand = rng(`cruciverba:${day}`);
  const hard = day >= HARD_FROM;
  const SIZE = hard ? 15 : 13;
  const TARGET = hard ? WORDS_BY_WEEKDAY[new Date(day + "T12:00:00Z").getUTCDay()] : 9;
  const source = hard ? DEFINIZIONI_DIFFICILI : DEFINIZIONI;
  const pool = shuffle(source.filter(([w]) => w.length >= 3 && w.length <= (hard ? 12 : 8)), rand);
  const grid: (string | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const placed: Placed[] = [];
  const get = (r: number, c: number) => (r >= 0 && c >= 0 && r < SIZE && c < SIZE ? grid[r][c] : null);

  const put = (p: Placed) => {
    for (let i = 0; i < p.word.length; i++) grid[p.r + (p.across ? 0 : i)][p.c + (p.across ? i : 0)] = p.word[i];
    placed.push(p);
  };

  /** Numero di incroci se la parola si può mettere lì, -1 se non si può. */
  const fits = (word: string, r: number, c: number, across: boolean) => {
    const dr = across ? 0 : 1;
    const dc = across ? 1 : 0;
    const endR = r + dr * (word.length - 1);
    const endC = c + dc * (word.length - 1);
    if (r < 0 || c < 0 || endR >= SIZE || endC >= SIZE) return -1;
    if (get(r - dr, c - dc) || get(endR + dr, endC + dc)) return -1;
    let crossings = 0;
    for (let i = 0; i < word.length; i++) {
      const rr = r + dr * i;
      const cc = c + dc * i;
      const cur = grid[rr][cc];
      if (cur) {
        if (cur !== word[i]) return -1;
        crossings++;
      } else if (get(rr + dc, cc + dr) || get(rr - dc, cc - dr)) return -1; // niente lettere accostate
    }
    return crossings === word.length ? -1 : crossings;
  };

  const first = pool.find(([w]) => w.length >= 6)!;
  put({ word: first[0], clue: first[1], r: Math.floor(SIZE / 2), c: Math.floor((SIZE - first[0].length) / 2), across: true });
  const used = new Set([first[0]]);

  for (let round = 0; round < 4 && placed.length < TARGET; round++) {
    for (const [word, clue] of pool) {
      if (placed.length >= TARGET) break;
      if (used.has(word)) continue;
      let best: { r: number; c: number; across: boolean; score: number } | null = null;
      for (const p of placed) {
        for (let i = 0; i < p.word.length; i++) {
          const pr = p.r + (p.across ? 0 : i);
          const pc = p.c + (p.across ? i : 0);
          for (let j = 0; j < word.length; j++) {
            if (word[j] !== p.word[i]) continue;
            const across = !p.across;
            const r = across ? pr : pr - j;
            const c = across ? pc - j : pc;
            const n = fits(word, r, c, across);
            if (n < 1) continue;
            // preferisce più incroci e schemi compatti
            const score = n * 10 - Math.abs(r - SIZE / 2) - Math.abs(c - SIZE / 2) + rand();
            if (!best || score > best.score) best = { r, c, across, score };
          }
        }
      }
      if (best) {
        put({ word, clue, r: best.r, c: best.c, across: best.across });
        used.add(word);
      }
    }
  }

  // ritaglio
  let minR = SIZE, maxR = 0, minC = SIZE, maxC = 0;
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++)
      if (grid[r][c]) {
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  const cells: (string | null)[] = [];
  for (let r = minR; r <= maxR; r++) for (let c = minC; c <= maxC; c++) cells.push(grid[r][c]);

  // numerazione classica: da sinistra a destra, dall'alto in basso
  const starts = new Map<string, Placed[]>();
  for (const p of placed) {
    const k = `${p.r - minR},${p.c - minC}`;
    starts.set(k, [...(starts.get(k) ?? []), p]);
  }
  const numbers: (number | null)[] = Array(rows * cols).fill(null);
  const entries: Entry[] = [];
  let n = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const ps = starts.get(`${r},${c}`);
      if (!ps) continue;
      n++;
      numbers[r * cols + c] = n;
      for (const p of ps) entries.push({ num: n, dir: p.across ? "orizzontale" : "verticale", row: r, col: c, answer: p.word, clue: p.clue });
    }
  const letters = cells.filter(Boolean).length;
  return { rows, cols, cells, numbers, entries, par: Math.max(180, letters * (hard ? 12 : 9)) };
}

/** Indici delle caselle di una definizione. */
export function entryCells(cw: Crossword, e: Entry): number[] {
  return Array.from({ length: e.answer.length }, (_, i) => (e.row + (e.dir === "verticale" ? i : 0)) * cw.cols + e.col + (e.dir === "orizzontale" ? i : 0));
}
