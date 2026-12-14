import { Compass, Grid3x3, Music, PencilLine, Type, type LucideIcon } from "lucide-react";
import type { GameId } from "../types";

/** Giorno di oggi in Italia (i giochi cambiano a mezzanotte, ora di Roma). */
export function gameDay(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Numero del giorno dall'inizio dei giochi (1 = 1 dicembre 2026). */
export function dayNumber(day: string): number {
  return Math.round((Date.parse(day + "T12:00:00Z") - Date.parse("2026-12-01T12:00:00Z")) / 86400000) + 1;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Generatore pseudo-casuale con seme: stesso giorno = stessa partita per tutti. */
export function rng(seed: string) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Elemento del giorno da una lista: le liste vengono rimescolate a cicli
 * (con un seme per ciclo), così non si ripete nulla finché la lista non è finita.
 */
export function pickOfDay<T>(list: T[], game: GameId, day: string): T {
  const n = dayNumber(day) - 1;
  const cycle = Math.floor(n / list.length);
  const order = shuffle(list.map((_, i) => i), rng(`${game}:ciclo:${cycle}`));
  return list[order[((n % list.length) + list.length) % list.length]];
}

export const GAMES: Record<GameId, { title: string; icon: LucideIcon; desc: string; max: string }> = {
  parola: { title: "Parola del giorno", icon: Type, desc: "Indovina la parola di 5 o 6 lettere in 6 tentativi.", max: "6 tentativi" },
  sudoku: { title: "Sudoku", icon: Grid3x3, desc: "Un sudoku nuovo ogni giorno: facile a inizio settimana, difficile nel weekend.", max: "a tempo" },
  cruciverba: { title: "Cruciverba del giorno", icon: PencilLine, desc: "Un cruciverba con definizioni in italiano: più ricco e difficile verso il weekend.", max: "a tempo" },
  dove: { title: "Dove e quando", icon: Compass, desc: "Cinque foto storiche: indovina sulla mappa dove sono state scattate e in che anno.", max: "5 foto" },
  canzone: { title: "Indovina la canzone", icon: Music, desc: "Ascolta l'inizio di una canzone famosa: ogni tentativo ne sblocchi un pezzo in più.", max: "6 tentativi" },
};
export const GAME_IDS = Object.keys(GAMES) as GameId[];

/** Punti 0–6 per i giochi a tentativi: 6 al primo colpo, 1 al sesto, 0 se non indovinato. */
export const pointsByAttempts = (solved: boolean, attempts: number) => (solved ? Math.max(1, 7 - attempts) : 0);

/** Punti 0–6 per i giochi a tempo (sudoku, cruciverba), con penalità per gli aiuti. */
export function pointsByTime(seconds: number, hints: number, par: number) {
  const ratio = seconds / par;
  const base = ratio <= 0.5 ? 6 : ratio <= 0.8 ? 5 : ratio <= 1.2 ? 4 : ratio <= 1.8 ? 3 : ratio <= 3 ? 2 : 1;
  return Math.max(1, base - hints);
}

/** Lunedì (YYYY-MM-DD) della settimana di `day`. */
export function weekStart(day: string): string {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function addDaysIso(day: string, n: number): string {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Confronto tollerante per le risposte scritte (accenti, maiuscole, articoli). */
export function normalizeAnswer(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\b(il|lo|la|i|gli|le|l|un|una|the|di|del|della|de)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
