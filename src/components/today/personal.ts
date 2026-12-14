import type { HubState } from "@/lib/types";
import { usageOf } from "@/lib/usage";
import { formatEur } from "@/lib/budget";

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

  return out;
}
