/**
 * Abitudini: sono attività con `habit: true` che si ripetono ogni giorno (o solo in certi giorni).
 * Restano nel modello delle attività, così compaiono già in Oggi, in Attività e nel riassunto;
 * qui le regole della sezione Abitudini (spunta di un giorno qualsiasi, serie, percentuali).
 */
import { iso, newTask, streak, todayIso } from "./work";
import type { HubState, Task } from "./types";

export const WEEKDAYS = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"] as const;
/** Ordine dei giorni all'italiana: da lunedì. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const parse = (s: string) => new Date(s + "T12:00:00");
export const shift = (day: string, n: number) => {
  const d = parse(day);
  d.setDate(d.getDate() + n);
  return iso(d);
};

export const isHabit = (t: Task) => t.habit;
export const activeHabits = (s: HubState) => s.work.tasks.filter((t) => t.habit && !t.archived);

/** L'abitudine va fatta in quel giorno? */
export const scheduled = (t: Task, day: string) => !t.days?.length || t.days.includes(parse(day).getDay());
export const doneOn = (t: Task, day: string) => t.history.includes(day);

/** Primo giorno da oggi in poi in cui l'abitudine va fatta e non è ancora fatta: è la sua «scadenza». */
function nextOpen(t: Pick<Task, "days" | "history">, from = todayIso()) {
  let d = from;
  for (let i = 0; i < 14; i++, d = shift(d, 1)) if ((!t.days?.length || t.days.includes(parse(d).getDay())) && !t.history.includes(d)) return d;
  return d;
}

/** Spunta o toglie la spunta in un giorno (anche passato, per sistemare una dimenticanza). */
export function toggleDay(t: Task, day: string): Task {
  const history = doneOn(t, day) ? t.history.filter((h) => h !== day) : [...t.history, day].sort().slice(-800);
  return { ...t, history, status: "da-fare", doneAt: null, due: nextOpen({ days: t.days, history }) };
}

export function newHabit(title: string, days?: number[]): Task {
  const d = days?.length && days.length < 7 ? [...days].sort() : undefined;
  return newTask({ title, habit: true, repeat: "giornaliera", days: d, due: nextOpen({ days: d, history: [] }) });
}

/** Cambia i giorni di un'abitudine (vuoto o tutti = ogni giorno). */
export const withDays = (t: Task, days: number[]): Task => {
  const d = days.length && days.length < 7 ? [...days].sort() : undefined;
  return { ...t, days: d, due: nextOpen({ days: d, history: t.history }) };
};

/** Serie migliore di sempre. */
export function bestStreak(t: Task): number {
  if (!t.history.length) return 0;
  const days = [...new Set(t.history)].sort();
  let best = 0;
  for (const end of days) best = Math.max(best, streak(t, end));
  return best;
}

/** Percentuale di giorni fatti fra quelli previsti negli ultimi `n` giorni (oggi compreso solo se già fatto). */
export function rate(t: Task, n = 30, today = todayIso()): number | null {
  let due = 0;
  let done = 0;
  const start = t.createdAt ? iso(new Date(t.createdAt)) : "";
  for (let i = 0; i < n; i++) {
    const d = shift(today, -i);
    if (d < start && !doneOn(t, d)) break;
    if (!scheduled(t, d)) continue;
    if (d === today && !doneOn(t, d)) continue;
    due++;
    if (doneOn(t, d)) done++;
  }
  return due ? Math.round((done / due) * 100) : null;
}

/** Abitudini di un giorno: quelle previste, quante fatte. */
export function dayProgress(habits: Task[], day = todayIso()) {
  const due = habits.filter((h) => scheduled(h, day));
  return { due, done: due.filter((h) => doneOn(h, day)) };
}

export const daysLabel = (t: Pick<Task, "days">) =>
  !t.days?.length ? "Ogni giorno" : t.days.length === 5 && [1, 2, 3, 4, 5].every((d) => t.days!.includes(d)) ? "Dal lunedì al venerdì" : t.days.length === 2 && t.days.includes(0) && t.days.includes(6) ? "Nel fine settimana" : WEEK_ORDER.filter((d) => t.days!.includes(d)).map((d) => WEEKDAYS[d]).join(", ");
