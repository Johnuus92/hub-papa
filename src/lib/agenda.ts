import { upcomingCoupons, positions } from "./finance";
import type { Deadline, HubState, Repeat } from "./types";
import { nextDue } from "./work";
import { italianHolidays } from "./job";
import { localWhen, tvFor } from "./sport";

/** Un evento dell'agenda dell'hub (scadenza, movimento futuro, cedola, promemoria). */
export interface AgendaItem {
  key: string; // univoca per occorrenza
  source: "scadenza" | "budget" | "cedola" | "promemoria";
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM o ""
  amount: number | null;
  sign: 1 | -1 | 0; // +1 incasso, -1 pagamento
  remindDays: number | null;
  note: string;
  refId: string; // id dell'oggetto di origine
  done: boolean;
  discreet?: boolean; // scadenze generali: compaiono solo quando è il momento di avvisare
  endTime?: string; // ora di fine (sul primo giorno, o l'unico)
  endDate?: string; // ultimo giorno di un evento su più giorni
  location?: string;
  day?: [number, number]; // evento su più giorni: giorno n di m
  repeats?: boolean; // si ripete: mostrata una volta sola (collapseRepeats)
  holiday?: boolean; // festività riconosciuta in automatico
  sport?: boolean; // partita di una squadra preferita
  remindMin?: number; // attività con orario: avviso N minuti prima
}

const MONTHS_STEP: Record<Repeat, number> = { no: 0, settimanale: 0, mensile: 1, bimestrale: 2, trimestrale: 3, quadrimestrale: 4, semestrale: 6, annuale: 12, biennale: 24 };

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseIso = (s: string) => new Date(s + "T12:00:00");

/** Occorrenze di una scadenza tra `from` e `to` (inclusi). */
export function occurrences(d: Deadline, from: Date, to: Date): string[] {
  const start = parseIso(d.date);
  if (d.repeat === "no") return start >= from && start <= to ? [d.date] : [];
  const out: string[] = [];
  const day = start.getDate();
  for (let i = 0; i < 1000; i++) {
    let cur: Date;
    if (d.repeat === "settimanale") cur = new Date(start.getTime() + i * 7 * 86400000);
    else {
      cur = new Date(start.getFullYear(), start.getMonth() + i * MONTHS_STEP[d.repeat], 1, 12);
      const last = new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate();
      cur.setDate(Math.min(day, last));
    }
    if (cur > to || (d.until && iso(cur) > d.until)) break;
    if (cur >= from) out.push(iso(cur));
  }
  return out;
}

/** Tutti gli eventi tra `from` e `to`. */
export function agenda(state: HubState, from: Date, to: Date): AgendaItem[] {
  const items: AgendaItem[] = [];

  for (const d of state.notifications.deadlines) {
    // finestra "si può fare da… a…": stesso scarto in giorni per ogni occorrenza
    const windowDays = d.opens ? Math.round((parseIso(d.date).getTime() - parseIso(d.opens).getTime()) / 86400000) : 0;
    const long = new Date(to.getTime() + windowDays * 86400000);
    for (const date of windowDays > 0 ? occurrences(d, from, long) : []) {
      const open = iso(new Date(parseIso(date).getTime() - windowDays * 86400000));
      if (open < iso(from) || open > iso(to)) continue;
      const until = parseIso(date).toLocaleDateString("it-IT", { day: "numeric", month: "long" });
      items.push({
        key: `o:${d.id}:${date}`,
        source: "promemoria",
        title: `Da oggi si può fare: ${d.title}`,
        date: open,
        time: "",
        amount: null,
        sign: 0,
        remindDays: 0,
        note: `C'è tempo fino al ${until}`,
        refId: d.id,
        done: d.done.includes(date),
        discreet: !!d.preset,
      });
    }
    const span = d.endDate && d.endDate > d.date ? Math.round((parseIso(d.endDate).getTime() - parseIso(d.date).getTime()) / 86400000) : 0;
    const skip = new Set(d.skip ?? []);
    if (span > 0) {
      // i giorni successivi di un evento lungo (il primo giorno è aggiunto più sotto, come sempre)
      for (const occ of occurrences(d, new Date(from.getTime() - span * 86400000), to)) {
        if (skip.has(occ)) continue;
        for (let i = 1; i <= span; i++) {
          const date = iso(new Date(parseIso(occ).getTime() + i * 86400000));
          if (date < iso(from) || date > iso(to)) continue;
          items.push({
            key: `m:${d.id}:${occ}:${date}`,
            source: d.kind === "promemoria" ? "promemoria" : "scadenza",
            title: d.title,
            date,
            time: "",
            amount: null,
            sign: 0,
            remindDays: null,
            note: d.note,
            refId: d.id,
            done: d.done.includes(occ),
            discreet: !!d.preset,
            location: d.location,
            endTime: i === span ? d.endTime : undefined,
            day: [i + 1, span + 1],
          });
        }
      }
    }
    for (const date of occurrences(d, from, to)) {
      if (skip.has(date)) continue;
      items.push({
        key: `s:${d.id}:${date}`,
        source: d.kind === "promemoria" ? "promemoria" : "scadenza",
        title: d.title,
        date,
        time: d.time,
        amount: d.amount,
        sign: d.kind === "pagamento" ? -1 : d.kind === "incasso" ? 1 : 0,
        remindDays: d.remindDays,
        note: d.note,
        refId: d.id,
        done: d.done.includes(date),
        discreet: !!d.preset,
        endTime: span ? undefined : d.endTime,
        endDate: span ? d.endDate && iso(new Date(parseIso(date).getTime() + span * 86400000)) : undefined,
        location: d.location,
        day: span ? [1, span + 1] : undefined,
      });
    }
  }

  const fromIso = iso(from);
  const toIso = iso(to);
  const cats = new Map(state.budget.categories.map((c) => [c.id, c.name]));
  for (const t of state.budget.transactions) {
    if (t.remindDays == null || t.date < fromIso || t.date > toIso) continue;
    items.push({
      key: `b:${t.id}`,
      source: "budget",
      title: t.name || t.note || cats.get(t.categoryId) || (t.kind === "spesa" ? "Spesa" : "Entrata"),
      date: t.date,
      time: "",
      amount: t.amount,
      sign: t.kind === "spesa" ? -1 : 1,
      remindDays: t.remindDays,
      note: cats.get(t.categoryId) ?? "",
      refId: t.id,
      done: false,
    });
  }

  const months = Math.ceil((to.getTime() - from.getTime()) / (30 * 86400000)) + 1;
  for (const p of positions(state.portfolios.assets, state.portfolios.trades)) {
    if (!p.asset.bond || p.qty <= 0) continue;
    for (const c of upcomingCoupons(p.asset.bond, p.qty, months, from)) {
      const date = iso(c.date);
      if (date > toIso) continue;
      items.push({
        key: `c:${p.asset.id}:${date}`,
        source: "cedola",
        title: `Cedola ${p.asset.name}`,
        date,
        time: "",
        amount: c.amount,
        sign: 1,
        remindDays: 1,
        note: `Lorda, ${p.asset.currency}`,
        refId: p.asset.id,
        done: false,
      });
    }
  }

  // attività con una data (le ripetute: tutte le occorrenze future)
  for (const t of state.work?.tasks ?? []) {
    if (!t.due || t.archived || t.habit) continue; // le abitudini stanno nella loro sezione
    const dates: string[] = [];
    if (t.repeat === "no") dates.push(t.due);
    else {
      let d: string | null = t.due;
      for (let i = 0; d && d <= toIso && i < 400; i++) {
        dates.push(d);
        d = nextDue(t, d);
      }
    }
    for (const date of dates) {
      if (date < fromIso || date > toIso) continue;
      items.push({
        key: `t:${t.id}:${date}`,
        source: "promemoria",
        title: t.title,
        date,
        time: t.time,
        amount: null,
        sign: 0,
        remindDays: t.habit || t.remind === null ? null : t.remind && t.remind >= 1440 ? Math.round(t.remind / 1440) : 0,
        ...(t.remind != null && t.remind < 1440 ? { remindMin: t.remind } : {}),
        ...(t.location ? { location: t.location } : {}),
        note: t.tags.join(", "),
        refId: t.id,
        done: t.status === "fatta" || t.history.includes(date),
      });
    }
  }

  // eventi e attività in cui un altro utente ci ha taggato
  const dismissed = new Set(state.notifications.dismissed);
  for (const x of state.shared?.incoming ?? []) {
    const fake: Deadline = { id: x.id, title: x.title, kind: "promemoria", amount: null, date: x.date, time: x.time, repeat: x.repeat, remindDays: 0, note: x.note, done: [] };
    for (const date of occurrences(fake, from, to)) {
      const key = `x:${x.id}:${date}`;
      items.push({
        key,
        source: "promemoria",
        title: x.title,
        date,
        time: x.time,
        amount: null,
        sign: 0,
        remindDays: 0,
        note: `Con ${x.owner_name}${x.note ? ` · ${x.note}` : ""}`,
        refId: x.id,
        done: dismissed.has(key),
      });
    }
  }

  // partite delle squadre preferite (e Formula 1)
  if (state.sport?.inCalendar) {
    const f0 = iso(from), t0 = iso(to);
    for (const f of state.sport.fixtures) {
      const w = localWhen(f);
      if (w.date < f0 || w.date > t0) continue;
      items.push({
        key: `sp:${f.id}`,
        source: "promemoria",
        title: `${f.title}${f.score ? ` ${f.score}` : ""}`,
        date: w.date,
        time: w.time,
        amount: null,
        sign: 0,
        remindDays: state.sport.remind === "no" || f.completed ? null : 0,
        note: [f.competition, !f.completed && tvFor(state, f.league) ? `In TV: ${tvFor(state, f.league)}` : "", f.venue].filter(Boolean).join(" · "),
        refId: f.id,
        done: false,
        discreet: true,
        sport: true,
        location: f.venue,
      });
    }
  }

  // festività italiane (con il santo patrono, se indicato nelle impostazioni del lavoro)
  if (state.settings.holidays !== false) {
    const f = iso(from), t = iso(to);
    for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
      for (const [date, name] of italianHolidays(y, state.job?.patron ?? "")) {
        if (date < f || date > t) continue;
        const wd = parseIso(date).getDay();
        const ponte = wd === 2 ? "Possibile ponte lunedì" : wd === 4 ? "Possibile ponte venerdì" : wd === 0 || wd === 6 ? "Cade nel fine settimana" : "";
        items.push({
          key: `f:${date}`,
          source: "promemoria",
          title: name,
          date,
          time: "",
          amount: null,
          sign: 0,
          remindDays: state.settings.holidayRemind ?? 1,
          note: ["Festività", ponte].filter(Boolean).join(" · "),
          refId: "",
          done: false,
          discreet: true,
          holiday: true,
        });
      }
    }
  }

  return items.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

/** true se oggi rientra nella finestra di avviso dell'evento (e non è passato da più di 30 giorni). */
export function isDue(item: AgendaItem, today = new Date()) {
  if (item.done || item.remindDays == null) return false;
  const d = parseIso(item.date);
  const warn = new Date(d.getTime() - item.remindDays * 86400000);
  return iso(warn) <= iso(today);
}

/**
 * Le cose che si ripetono (ogni giorno, ogni settimana…) compaiono una volta sola: la prossima
 * occorrenza ancora da fare, segnata con `repeats` per mostrare il simbolo ↻.
 */
export function collapseRepeats<G extends { items: AgendaItem[] }>(groups: G[]): G[] {
  const count = new Map<string, number>();
  for (const g of groups) for (const i of g.items) count.set(`${i.source}:${i.refId}`, (count.get(`${i.source}:${i.refId}`) ?? 0) + 1);
  const shown = new Set<string>();
  return groups.map((g) => ({
    ...g,
    items: g.items
      .filter((i) => {
        const k = `${i.source}:${i.refId}`;
        if ((count.get(k) ?? 0) < 2 || i.done) return true;
        if (shown.has(k)) return false;
        shown.add(k);
        return true;
      })
      .map((i) => ((count.get(`${i.source}:${i.refId}`) ?? 0) > 1 ? { ...i, repeats: true } : i)),
  }));
}
