import type { Effort, Task } from "./types";
import { todayIso } from "./work";

export const EFFORTS: { id: Effort; label: string; min: number; hint: string }[] = [
  { id: "rapida", label: "Rapida", min: 5, hint: "pochi minuti" },
  { id: "breve", label: "Breve", min: 20, hint: "un quarto d'ora, mezz'ora" },
  { id: "concentrata", label: "Concentrata", min: 50, hint: "circa un'ora di testa" },
  { id: "lunga", label: "Lunga", min: 120, hint: "mezza giornata o più" },
];
export const EFFORT = Object.fromEntries(EFFORTS.map((e) => [e.id, e])) as Record<Effort, (typeof EFFORTS)[number]>;

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const RULES: [RegExp, Effort][] = [
  [/\b(trasloc|dichiarazione|730|imu|pulizie|ristruttur|riordinare\s+(la\s+)?(casa|cantina|garage)|studiare|esame|progetto|viaggio\s+da\s+organizzare|organizzare)\w*/, "lunga"],
  [/\b(scrivere|preparare|sistemare|analizzare|rivedere|confrontare|compilare|leggere|ricerca|cercare|valutare|bilancio|budget|portafoglio|riunione|colloquio|visita|medico|dentista)\w*/, "concentrata"],
  [/\b(comprare|compra|spesa|prenotare|prenota|ritirare|ritiro|portare|lavare|cucinare|riparare|aggiornare|stampare|spedire|banca|posta|farmacia)\w*/, "breve"],
  [/\b(chiamare|chiama|telefonare|telefona|richiamare|pagare|paga|mandare|manda|inviare|invia|rispondere|rispondi|messaggio|mail|email|whatsapp|ricordare|controllare|verificare|bonifico|annaffiare|buttare)\w*/, "rapida"],
];

/** Impegno indovinato dal titolo (si può sempre cambiare a mano). */
export function guessEffort(title: string): Effort {
  const t = fold(title);
  for (const [re, e] of RULES) if (re.test(t)) return e;
  return t.split(/\s+/).length <= 3 ? "breve" : "concentrata";
}
export const effortOf = (t: Pick<Task, "effort" | "title">): Effort => t.effort ?? guessEffort(t.title);
export const effortMin = (t: Pick<Task, "effort" | "title">) => EFFORT[effortOf(t)].min;

const dayOf = (ms: number) => new Date(ms).toLocaleDateString("en-CA");

/** Carico di oggi: attività in programma rimaste e già fatte, in minuti stimati. */
export function todayLoad(tasks: Task[], today = todayIso()) {
  tasks = tasks.filter((t) => !t.habit); // le abitudini si contano a parte
  const open = tasks.filter((t) => t.status !== "fatta" && t.due && (t.due === today || (t.habit && t.due <= today)) && !t.history.includes(today));
  const done = tasks.filter((t) => (t.status === "fatta" && t.doneAt && dayOf(t.doneAt) === today) || t.history.includes(today));
  const sum = (l: Task[]) => l.reduce((n, t) => n + effortMin(t), 0);
  return { open, done, left: sum(open), doneMin: sum(done) };
}

export const fmtMin = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
