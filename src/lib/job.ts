import type { JobData, LeaveEntry, LeaveType, WorkSlot } from "./types";

/** Lavoro: giorni e ore di lavoro, festività italiane, ferie e permessi, saldi. */

export const LEAVE: Record<LeaveType, { label: string; short: string; color: string; off: boolean }> = {
  ferie: { label: "Ferie", short: "Ferie", color: "#0ea5e9", off: true },
  permesso: { label: "Permesso", short: "Permesso", color: "#8b5cf6", off: false },
  malattia: { label: "Malattia", short: "Malattia", color: "#ef4444", off: true },
  festivo: { label: "Chiusura / festivo", short: "Chiusura", color: "#f59e0b", off: true },
  smart: { label: "Smart working", short: "Smart", color: "#10b981", off: false },
  trasferta: { label: "Trasferta", short: "Trasferta", color: "#64748b", off: false },
  straordinario: { label: "Straordinario", short: "Straord.", color: "#d946ef", off: false },
};
export const WEEKDAYS_IT = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];

const pad = (n: number) => String(n).padStart(2, "0");
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (s: string) => new Date(s + "T12:00:00");
const mins = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** Pasqua (algoritmo di Gauss/Meeus) */
function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day, 12);
}

/** Festività nazionali italiane (il 4 ottobre, San Francesco, è di nuovo festa nazionale dal 2026). */
export function italianHolidays(y: number, patron = ""): Map<string, string> {
  const m = new Map<string, string>([
    [`${y}-01-01`, "Capodanno"], [`${y}-01-06`, "Epifania"], [`${y}-04-25`, "Festa della Liberazione"], [`${y}-05-01`, "Festa dei lavoratori"],
    [`${y}-06-02`, "Festa della Repubblica"], [`${y}-08-15`, "Ferragosto"], [`${y}-11-01`, "Ognissanti"], [`${y}-12-08`, "Immacolata"],
    [`${y}-12-25`, "Natale"], [`${y}-12-26`, "Santo Stefano"],
  ]);
  if (y >= 2026) m.set(`${y}-10-04`, "San Francesco");
  const e = easter(y);
  m.set(isoOf(e), "Pasqua");
  m.set(isoOf(new Date(e.getTime() + 86400000)), "Lunedì dell'Angelo");
  if (/^\d{2}-\d{2}$/.test(patron)) m.set(`${y}-${patron}`, "Santo patrono");
  return m;
}

/**
 * Clic su un giorno del calendario del lavoro con un tipo scelto:
 * se quel giorno ha già quel tipo lo toglie (spezzando un periodo se serve), altrimenti lo imposta (un tipo per giorno).
 */
export function toggleLeaveDay(entries: LeaveEntry[], date: string, type: LeaveType, makeId: () => string, mode: "toggle" | "set" = "toggle"): LeaveEntry[] {
  const covering = entries.filter((e) => entryDays(e).includes(date));
  const already = covering.some((e) => e.type === type && !e.start);
  let out = entries;
  // toglie il giorno da tutte le voci che lo coprono (spezzando i periodi)
  for (const e of covering) {
    out = out.filter((x) => x.id !== e.id);
    const days = entryDays(e);
    const before = days.filter((d) => d < date);
    const after = days.filter((d) => d > date);
    const { endDate: _drop, ...base } = e;
    void _drop;
    const part = (ds: string[]): LeaveEntry => ({ ...base, id: makeId(), date: ds[0], ...(ds.length > 1 ? { endDate: ds[ds.length - 1] } : {}) });
    if (before.length) out.push(part(before));
    if (after.length) out.push(part(after));
  }
  if (!(already && mode === "toggle")) out.push({ id: makeId(), type, date, note: "" });
  return [...out].sort((a, b) => a.date.localeCompare(b.date));
}

/** Giorni coperti da una voce (inclusi). */
export function entryDays(e: LeaveEntry): string[] {
  const out: string[] = [];
  const end = e.endDate && e.endDate > e.date ? e.endDate : e.date;
  for (let d = at(e.date); isoOf(d) <= end && out.length < 400; d = new Date(d.getTime() + 86400000)) out.push(isoOf(d));
  return out;
}

export const slotMinutes = (slots: WorkSlot[]) => slots.reduce((t, s) => t + Math.max(0, mins(s.end) - mins(s.start)), 0);
export const fmtHours = (m: number) => `${Math.floor(m / 60)}h${m % 60 ? ` ${pad(m % 60)}` : ""}`;

export interface WorkDay {
  date: string;
  slots: WorkSlot[]; // turni effettivi (dopo ferie/permessi)
  planned: WorkSlot[]; // turni da orario
  holiday: string | null;
  entries: LeaveEntry[];
}

/** Situazione di ogni giorno tra from e to (YYYY-MM-DD). */
export function workDays(job: JobData, from: string, to: string): WorkDay[] {
  const byDay = new Map<string, LeaveEntry[]>();
  for (const e of job.entries) for (const d of entryDays(e)) if (d >= from && d <= to) byDay.set(d, [...(byDay.get(d) ?? []), e]);
  const hol = new Map<number, Map<string, string>>();
  const out: WorkDay[] = [];
  for (let d = at(from); isoOf(d) <= to; d = new Date(d.getTime() + 86400000)) {
    const iso = isoOf(d);
    const y = d.getFullYear();
    if (!hol.has(y)) hol.set(y, italianHolidays(y, job.patron));
    const holiday = job.holidays ? hol.get(y)!.get(iso) ?? null : null;
    const planned = job.week[d.getDay()] ?? [];
    const entries = byDay.get(iso) ?? [];
    let slots = holiday ? [] : planned;
    if (entries.some((e) => LEAVE[e.type].off)) slots = [];
    // permesso a ore: toglie quella fascia dal turno
    for (const e of entries.filter((x) => x.type === "permesso" && x.start && x.end)) {
      slots = slots.flatMap((s) => {
        const a = mins(s.start), b = mins(s.end), pa = mins(e.start!), pb = mins(e.end!);
        if (pb <= a || pa >= b) return [s];
        const parts: WorkSlot[] = [];
        if (pa > a) parts.push({ start: s.start, end: e.start! });
        if (pb < b) parts.push({ start: e.end!, end: s.end });
        return parts;
      });
    }
    // permesso senza orario = giornata intera
    if (entries.some((x) => x.type === "permesso" && !(x.start && x.end))) slots = [];
    out.push({ date: iso, slots, planned, holiday, entries });
  }
  return out;
}

/** Saldo dell'anno: ferie in giorni lavorativi, permessi in ore. */
export function balance(job: JobData, year: number) {
  const days = workDays(job, `${year}-01-01`, `${year}-12-31`);
  let ferie = 0;
  let permessoMin = 0;
  let malattia = 0;
  let straordinarioMin = 0;
  for (const d of days) {
    const plannedMin = d.holiday ? 0 : slotMinutes(d.planned);
    for (const e of d.entries) {
      if (e.type === "ferie" && plannedMin > 0) ferie++;
      if (e.type === "malattia" && plannedMin > 0) malattia++;
      if (e.type === "permesso") permessoMin += e.start && e.end ? Math.max(0, mins(e.end) - mins(e.start)) : plannedMin;
      if (e.type === "straordinario" && e.start && e.end) straordinarioMin += Math.max(0, mins(e.end) - mins(e.start));
    }
  }
  const a = job.allowance;
  const ferieTot = a.ferieDays + a.carryFerie;
  const permTot = (a.permessoHours + a.carryPermesso) * 60;
  return { ferie, ferieTot, ferieLeft: ferieTot - ferie, permessoMin, permTot, permLeft: permTot - permessoMin, malattia, straordinarioMin };
}

/** Voci di calendario del lavoro (turni, ferie/permessi, festività), nello stesso formato dell'agenda. */
export interface JobItem {
  key: string; // w: turno, l: ferie/permessi, h: festività
  title: string;
  date: string;
  time: string;
  endTime?: string;
  color: string;
  note: string;
  location?: string;
  refId: string;
}
export function jobAgenda(job: JobData | undefined, from: string, to: string, opts: { forSync?: boolean } = {}): JobItem[] {
  if (!job?.enabled) return [];
  const out: JobItem[] = [];
  for (const d of workDays(job, from, to)) {
    if (d.holiday && !opts.forSync && slotMinutes(d.planned) > 0)
      out.push({ key: `h:${d.date}`, title: d.holiday, date: d.date, time: "", color: "#f59e0b", note: "Festivo, non si lavora", refId: "" });
    if (job.showInCalendar && (!opts.forSync || job.syncShifts))
      d.slots.forEach((s, i) => out.push({ key: `w:${d.date}:${i}`, title: job.name || "Lavoro", date: d.date, time: s.start, endTime: s.end, color: "#475569", note: "", location: job.location || undefined, refId: "job" }));
    if (job.leaves)
      for (const e of d.entries)
        out.push({
          key: `l:${e.id}:${d.date}`,
          title: `${LEAVE[e.type].label}${e.note ? `: ${e.note}` : ""}`,
          date: d.date,
          time: e.start ?? "",
          endTime: e.end,
          color: LEAVE[e.type].color,
          note: e.note,
          refId: e.id,
        });
  }
  return out;
}
