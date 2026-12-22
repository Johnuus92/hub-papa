import type { HubState } from "@/lib/types";
import { usageOf } from "@/lib/usage";
import { formatEur } from "@/lib/budget";
import { activeHabits, dayProgress, doneOn, scheduled, shift } from "@/lib/habits";
import { streak } from "@/lib/work";

/** Frase «su misura»: compare solo se la persona usa davvero quella parte dell'hub. */
export interface PersonalNote {
  tema: string;
  testo: string;
}

function minutesIn(tz: string, d: Date) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const g = (t: string) => Number(f.find((p) => p.type === t)?.value ?? 0);
  return g("hour") * 60 + g("minute");
}
const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

/**
 * Cose da dire nel riassunto in base alle abitudini (sezioni più visitate, src/lib/usage.ts).
 * `now` arriva da fuori per non leggere l'orologio durante il disegno.
 */
export function personalNotes(state: HubState, day: string, isToday: boolean, now: number): PersonalNote[] {
  const out: PersonalNote[] = [];
  if (!isToday || !now) return out;
  const d = new Date(now);
  const weekend = d.getDay() === 0 || d.getDay() === 6;

  // mercati: chi segue la borsa vuole sapere quando aprono Piazza Affari e Wall Street
  if (!weekend && usageOf(state, "mercati", "portafogli", "analisi", "borsa") >= 2) {
    const rome = minutesIn("Europe/Rome", d);
    const nyOpen = 9 * 60 + 30 + (rome - minutesIn("America/New_York", d) + 1440) % 1440;
    if (rome < 9 * 60) out.push({ tema: "mercati", testo: `Piazza Affari apre alle 9:00 e Wall Street alle ${hm(nyOpen)}.` });
    else if (rome < nyOpen) out.push({ tema: "mercati", testo: `Piazza Affari è aperta e Wall Street apre alle ${hm(nyOpen)}.` });
    else if (rome < 17 * 60 + 30) out.push({ tema: "mercati", testo: "Sono aperte sia Piazza Affari sia Wall Street." });
  }

  // movimenti futuri del budget che scadono oggi (contano sempre: sono promemoria)
  const due = state.budget.transactions.filter((t) => t.date === day && t.remindDays != null);
  if (due.length) {
    const cat = (id: string) => state.budget.categories.find((c) => c.id === id)?.name ?? "";
    const first = due[0];
    const what = first.note || cat(first.categoryId) || (first.kind === "entrata" ? "un'entrata" : "una spesa");
    out.push({ tema: "budget", testo: `Oggi è previst${first.kind === "entrata" ? "a l'entrata" : "a la spesa"} «${what}» di ${formatEur(first.amount)}${due.length > 1 ? `, più altri ${due.length - 1} movimenti` : ""}.` });
  }

  // lista della spesa, se la usa
  const toBuy = state.shopping.items.filter((i) => !i.done).length;
  if (toBuy && usageOf(state, "spesa") >= 2) out.push({ tema: "spesa", testo: `Nella lista della spesa hai ${toBuy === 1 ? "una cosa" : `${toBuy} cose`} da prendere.` });

  // giochi del giorno, se ci gioca e oggi non li ha ancora fatti
  if (usageOf(state, "giochi") >= 2 && !Object.keys(state.games.results).some((k) => k.endsWith(`:${day}`)))
    out.push({ tema: "giochi", testo: "Non hai ancora fatto i giochi del giorno." });

  habitNotes(state, day, d, out);
  return out;
}

const q = (s: string) => `«${s}»`;
const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** Abitudini: quelle che restano oggi, la serie da non interrompere, il lunedì com'è andata la settimana. */
function habitNotes(state: HubState, day: string, d: Date, out: PersonalNote[]) {
  const habits = activeHabits(state);
  if (!habits.length) return;
  const { due, done } = dayProgress(habits, day);
  const left = due.filter((h) => !doneOn(h, day));
  if (due.length && !left.length) out.push({ tema: "abitudini", testo: due.length === 1 ? `Hai già fatto l'abitudine di oggi, ${q(due[0].title)}.` : `Hai già fatto tutte le ${due.length} abitudini di oggi: bel lavoro.` });
  else if (left.length) {
    // accanto al nome, la serie da non interrompere (da 3 giorni in su)
    const name = (h: (typeof left)[number]) => {
      const n = streak(h, day);
      return n >= 3 ? `${q(h.title)} (sei a ${n} giorni di fila)` : q(h.title);
    };
    const names = `${list(left.slice(0, 4).map(name))}${left.length > 4 ? ` e altre ${left.length - 4}` : ""}`;
    out.push({
      tema: "abitudini",
      testo: done.length
        ? `Hai già fatto ${done.length === 1 ? "un'abitudine" : `${done.length} abitudini`}; ${left.length === 1 ? "resta" : "restano"} ${names}.`
        : `Oggi ${left.length === 1 ? "c'è da fare l'abitudine" : "ci sono da fare le abitudini"} ${names}.`,
    });
  }
  // il lunedì: com'è andata la settimana appena finita
  if (d.getDay() === 1) {
    const week = Array.from({ length: 7 }, (_, i) => shift(day, i - 7));
    const stats = habits
      .map((h) => {
        const planned = week.filter((w) => scheduled(h, w));
        return { h, planned: planned.length, done: planned.filter((w) => doneOn(h, w)).length };
      })
      .filter((x) => x.planned);
    const planned = stats.reduce((n, x) => n + x.planned, 0);
    const doneW = stats.reduce((n, x) => n + x.done, 0);
    if (planned) {
      const best = [...stats].sort((a, b) => b.done / b.planned - a.done / a.planned)[0];
      out.push({
        tema: "abitudini",
        testo: `La settimana scorsa hai rispettato le abitudini ${Math.round((doneW / planned) * 100)} volte su 100${best && best.done ? `; la più costante è stata ${q(best.h.title)} (${best.done} su ${best.planned})` : ""}.`,
      });
    }
  }
}
