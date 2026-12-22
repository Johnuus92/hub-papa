import { newId } from "./defaults";
import type { HubState, Priority, Task, Workspace } from "./types";

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => new Date(s + "T12:00:00");
export const todayIso = () => iso(new Date());
export const isoInDays = (n: number) => iso(new Date(Date.now() + n * 86400000));

export const PRIORITY: Record<Priority, { label: string; color: string }> = {
  0: { label: "Nessuna", color: "var(--muted)" },
  1: { label: "Bassa", color: "#3b82f6" },
  2: { label: "Media", color: "#f59e0b" },
  3: { label: "Alta", color: "#ef4444" },
};

/** Colori pastello per le etichette (scelti in base al nome se non impostati). */
const TAG_PALETTE = ["#dbeafe:#1d4ed8", "#dcfce7:#15803d", "#f3e8ff:#7e22ce", "#fef3c7:#b45309", "#fee2e2:#b91c1c", "#e0f2fe:#0369a1", "#fce7f3:#be185d"];
export function tagStyle(tag: string) {
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [bg, fg] = TAG_PALETTE[h % TAG_PALETTE.length].split(":");
  return { background: bg, color: fg };
}

export function newTask(p: Partial<Task> & { title: string }): Task {
  return {
    id: newId(),
    status: "da-fare",
    priority: 0,
    due: null,
    time: "",
    repeat: "no",
    habit: false,
    history: [],
    tags: [],
    subtasks: [],
    note: "",
    createdAt: Date.now(),
    doneAt: null,
    ...p,
  };
}

/** Prossima data di un'attività ripetuta dopo `from`. */
export function nextDue(t: Task, from: string): string | null {
  if (!t.due || t.repeat === "no") return null;
  const d = parse(from);
  const start = parse(t.due);
  const day = start.getDate();
  switch (t.repeat) {
    case "giornaliera":
      // abitudine solo in certi giorni: si salta ai giorni scelti
      do d.setDate(d.getDate() + 1);
      while (t.days?.length && !t.days.includes(d.getDay()));
      return iso(d);
    case "settimanale":
      d.setDate(d.getDate() + 7);
      return iso(d);
    default: {
      const months = { mensile: 1, bimestrale: 2, trimestrale: 3, quadrimestrale: 4, semestrale: 6, annuale: 12, biennale: 24 }[t.repeat];
      const n = new Date(d.getFullYear(), d.getMonth() + months, 1, 12);
      n.setDate(Math.min(day, new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate()));
      return iso(n);
    }
  }
}

/** Segna come fatta: le ripetute passano alla prossima data e restano da fare. */
export function completeTask(t: Task, on = todayIso()): Task {
  if (t.repeat !== "no" && t.due) {
    const next = nextDue(t, t.due > on ? t.due : on) ?? t.due;
    return { ...t, history: [...t.history.filter((h) => h !== on), on].slice(-400), due: next, subtasks: t.subtasks.map((s) => ({ ...s, done: false })), notified: false };
  }
  return { ...t, status: "fatta", doneAt: Date.now() };
}

export function reopenTask(t: Task): Task {
  return { ...t, status: "da-fare", doneAt: null };
}

/** Giorni consecutivi in cui l'abitudine è stata fatta (fino a oggi o ieri). */
export function streak(t: Task, today = todayIso()): number {
  const set = new Set(t.history);
  const d = parse(today);
  const step = t.repeat === "settimanale" ? 7 : 1;
  // abitudine solo in certi giorni: i giorni liberi non interrompono la serie
  const off = (x: Date) => step === 1 && !!t.days?.length && !t.days.includes(x.getDay());
  if (!set.has(today)) d.setDate(d.getDate() - step);
  let n = 0;
  for (let guard = 0; guard < 2000; guard++) {
    if (off(d) && !set.has(iso(d))) {
      d.setDate(d.getDate() - 1);
      continue;
    }
    if (!(set.has(iso(d)) || (step === 7 && [...set].some((h) => Math.abs(parse(h).getTime() - d.getTime()) < 3.5 * 86400000)))) break;
    n++;
    d.setDate(d.getDate() - step);
  }
  return n;
}

export const isOpen = (t: Task) => t.status !== "fatta";

/** Converte una volta sola i vecchi promemoria e gli appunti nel nuovo formato. */
export function migrateWork(state: HubState): HubState {
  const w: Workspace = state.work;
  if (w.migrated) return state;
  const tasks = [
    ...w.tasks,
    ...state.reminders.map((r) =>
      newTask({
        id: r.id,
        title: r.text,
        due: r.due ? r.due.slice(0, 10) : null,
        time: r.due ? r.due.slice(11, 16) : "",
        status: r.done ? "fatta" : "da-fare",
        doneAt: r.done ? Date.now() : null,
        notified: r.notified,
      }),
    ),
  ];
  const notes = [...w.notes];
  if (state.notes.trim())
    notes.push({
      id: newId(), title: "Appunti", icon: "📝", folder: "", tags: [], body: state.notes, date: null, assetId: null,
      pinned: true, createdAt: Date.now(), updatedAt: Date.now(),
    });
  return { ...state, reminders: [], notes: "", work: { ...w, tasks, notes, migrated: true } };
}

/** Parole riconosciute nelle date scritte a mano: oggi, domani, lunedì, 12/1, 12 gennaio… */
const WEEKDAYS = ["domenica", "lunedi", "martedi", "mercoledi", "giovedi", "venerdi", "sabato"];
const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

export interface ParsedWhen {
  date: string | null;
  time: string;
  rest: string; // testo senza data e ora
}

export function parseWhen(input: string, now = new Date()): ParsedWhen {
  let text = ` ${input} `;
  let date: string | null = null;
  let time = "";
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const take = (re: RegExp) => {
    const m = re.exec(norm(text));
    if (!m) return null;
    text = text.slice(0, m.index) + " " + text.slice(m.index + m[0].length);
    return m;
  };
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  let m: RegExpExecArray | null;
  if (take(/\s(oggi|stasera|stamattina)\s/)) date = iso(base);
  else if (take(/\sdopodomani\s/)) date = iso(new Date(base.getTime() + 2 * 86400000));
  else if (take(/\sdomani\s/)) date = iso(new Date(base.getTime() + 86400000));
  else if ((m = take(/\s(?:tra|fra)\s(\d{1,3})\s(giorni|giorno|settimane|settimana)\s/))) {
    const n = Number(m[1]) * (m[2].startsWith("settiman") ? 7 : 1);
    date = iso(new Date(base.getTime() + n * 86400000));
  } else if ((m = take(/\s(?:il\s)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\s/)) && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : base.getFullYear();
    let d = new Date(y, Number(m[2]) - 1, Number(m[1]), 12);
    if (!m[3] && d < base) d = new Date(y + 1, Number(m[2]) - 1, Number(m[1]), 12);
    date = iso(d);
  } else if ((m = take(new RegExp(`\\s(?:il\\s)?(\\d{1,2})\\s(${MONTHS.join("|")})(?:\\s(\\d{4}))?\\s`)))) {
    const y = m[3] ? Number(m[3]) : base.getFullYear();
    let d = new Date(y, MONTHS.indexOf(m[2]), Number(m[1]), 12);
    if (!m[3] && d < base) d = new Date(y + 1, MONTHS.indexOf(m[2]), Number(m[1]), 12);
    date = iso(d);
  } else if ((m = take(new RegExp(`\\s(?:${"lun|mar|mer|gio|ven|sab|dom"}\\w*?\\s)?(${WEEKDAYS.join("|")})\\s`)))) {
    const target = WEEKDAYS.indexOf(m[1]);
    const diff = (target - base.getDay() + 7) % 7 || 7;
    date = iso(new Date(base.getTime() + diff * 86400000));
  }
  if ((m = take(/\s(?:alle\s|ore\s|h\s?)?(\d{1,2})[:.](\d{2})\s/)) || (m = take(/\s(?:alle|ore)\s(\d{1,2})\s/))) {
    const h = Number(m[1]);
    const mi = m[2] ? Number(m[2]) : 0;
    if (h < 24 && mi < 60) time = `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
    if (!date) date = iso(base);
  }
  return { date, time, rest: text.replace(/\s+/g, " ").trim() };
}

/** Scelte per l'avviso di un'attività (valore del menu ↔ campo Task.remind). */
export const TASK_REMIND: [string, string][] = [
  ["", "Il giorno stesso / all'ora"],
  ["5", "5 minuti prima"],
  ["15", "15 minuti prima"],
  ["30", "30 minuti prima"],
  ["60", "1 ora prima"],
  ["120", "2 ore prima"],
  ["1440", "1 giorno prima"],
  ["2880", "2 giorni prima"],
  ["10080", "1 settimana prima"],
  ["none", "Nessun avviso"],
];
export const remindToSelect = (r: Task["remind"]) => (r === null ? "none" : r == null || r === 0 ? "" : String(r));
export const remindFromSelect = (v: string): Task["remind"] => (v === "none" ? null : v === "" ? undefined : Number(v));
