import type { HubState } from "./types";
import { effortMin } from "./effort";

export interface DayStat {
  day: string; // YYYY-MM-DD
  done: number; // attività completate
  focus: number; // minuti di concentrazione
}

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOf = (ms: number) => isoDay(new Date(ms));
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
/** Lunedì della settimana di `d`. */
export const monday = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

/** Tutto ciò che è stato fatto, giorno per giorno, più l'ora quando si sa. */
export function activity(s: HubState) {
  const days = new Map<string, DayStat>();
  const hours = Array.from({ length: 24 }, () => 0);
  const get = (day: string) => days.get(day) ?? (days.set(day, { day, done: 0, focus: 0 }), days.get(day)!);
  let effortDone = new Map<string, number>();
  for (const t of s.work.tasks) {
    if (t.status === "fatta" && t.doneAt) {
      const day = dayOf(t.doneAt);
      get(day).done++;
      hours[new Date(t.doneAt).getHours()]++;
      effortDone.set(day, (effortDone.get(day) ?? 0) + effortMin(t));
    }
    for (const h of t.history) {
      get(h).done++;
      effortDone.set(h, (effortDone.get(h) ?? 0) + effortMin(t));
    }
  }
  for (const f of s.focus?.log ?? []) {
    get(dayOf(f.at)).focus += f.min;
    // la sessione finisce a f.at: si conta nell'ora in cui è stata fatta
    hours[new Date(f.at - (f.min * 60000) / 2).getHours()] += f.min / 25;
  }
  effortDone = new Map(effortDone);
  return { days, hours, effortDone };
}

/** Giorni di fila (fino a oggi, o fino a ieri se oggi non si è ancora fatto nulla) con almeno una cosa fatta. */
export function streakDays(days: Map<string, DayStat>, today: Date) {
  let d = today;
  const active = (x: Date) => {
    const s = days.get(isoDay(x));
    return !!s && (s.done > 0 || s.focus > 0);
  };
  if (!active(d)) d = addDays(d, -1);
  let n = 0;
  while (active(d) && n < 3650) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function weekTotals(days: Map<string, DayStat>, start: Date) {
  let done = 0;
  let focus = 0;
  let activeDays = 0;
  for (let i = 0; i < 7; i++) {
    const s = days.get(isoDay(addDays(start, i)));
    if (!s) continue;
    done += s.done;
    focus += s.focus;
    if (s.done || s.focus) activeDays++;
  }
  return { done, focus, activeDays };
}

/** La frase in evidenza della settimana. */
export function verdict(cur: ReturnType<typeof weekTotals>, prev: ReturnType<typeof weekTotals>, streak: number): { title: string; line: string } {
  const diff = cur.done - prev.done;
  if (!cur.done && !cur.focus) return { title: "Una settimana tutta da scrivere", line: "Completa un'attività o avvia un pomodoro: da qui in poi l'hub tiene il conto." };
  const title =
    cur.activeDays >= 6 ? "Settimana costante, quasi ogni giorno" :
    diff >= 3 ? "Settimana in crescita" :
    diff <= -3 ? "Settimana più leggera della scorsa" :
    cur.focus >= 240 ? "Settimana di concentrazione" : "Settimana regolare";
  const parts = [`${cur.done} ${cur.done === 1 ? "attività completata" : "attività completate"}`];
  if (prev.done || diff) parts.push(diff > 0 ? `${diff} in più della settimana scorsa` : diff < 0 ? `${-diff} in meno della settimana scorsa` : "come la settimana scorsa");
  if (cur.focus) parts.push(`${fmtH(cur.focus)} di concentrazione`);
  let line = parts.join(", ") + ".";
  if (streak >= 3) line += ` Sei a ${streak} giorni di fila.`;
  return { title, line };
}

export const fmtH = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)} min` : ""}`);
export { addDays };
