import type { CalEvent } from "@/components/calendar/useEvents";
import type { Task } from "@/lib/types";
import type { GamesWinner, SportNote } from "./useDayContext";

export interface SummaryInput {
  isToday: boolean;
  events: CalEvent[];
  tasks: Task[];
  overdue: Task[];
  spedizioni: { negozio: string; stato: string }[];
  sport: SportNote[];
  giochi: GamesWinner | null;
  perTe?: string[]; // frasi su misura (abitudini: mercati, spesa, giochi…)
  hour: number; // ora attuale (0-23), per i saluti
}

const t = (hhmm: string) => hhmm.replace(/^0(\d)/, "$1"); // 09:00 → 9:00
const q = (s: string) => `«${s}»`;
/** «a», «a e b», «a, b e c» */
export function list(xs: string[]) {
  return xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const NUM = ["", "un", "due", "tre", "quattro", "cinque", "sei"];
const n = (k: number) => NUM[k] ?? String(k);
const slot = (e: CalEvent) => (e.end ? `dalle ${t(e.time)} alle ${t(e.end)}` : `dalle ${t(e.time)}`);

/** Riassunto del giorno scritto come un breve testo, senza IA. */
export function writeDay(x: SummaryInput): string {
  const out: string[] = [];
  const day = x.isToday ? "Oggi" : "Quel giorno";
  const shifts = x.events.filter((e) => e.key.startsWith("w:") && e.time).sort((a, b) => a.time.localeCompare(b.time));
  const leaves = x.events.filter((e) => e.key.startsWith("l:"));
  const holiday = x.events.find((e) => e.source === "Festività");
  const sportKeys = new Set(["Sport"]);
  const agenda = x.events.filter((e) => e.kind !== "attivita" && !e.key.startsWith("w:") && !e.key.startsWith("l:") && e.source !== "Festività" && !sportKeys.has(e.source) && !e.done);

  // 1. festività e lavoro
  if (holiday) out.push(`${day} è ${holiday.title}.`);
  const leaveTxt = leaves.map((l) => l.title.split(":")[0].toLowerCase());
  const shiftTxt = shifts.length ? (shifts.length === 1 ? `lavori ${slot(shifts[0])}` : `${n(shifts.length)} turni di lavoro ${list(shifts.map(slot))}`) : "";
  if (leaveTxt.some((l) => l === "ferie")) out.push(`${day} sei in ferie: goditi la giornata.`);
  else if (leaveTxt.some((l) => l === "malattia")) out.push(`${day} sei in malattia: riposati.`);
  else if (leaveTxt.includes("smart working")) out.push(`${day} hai una giornata di smart working${shifts.length ? `, con ${shifts.length === 1 ? `orario ${slot(shifts[0])}` : `${n(shifts.length)} turni di lavoro ${list(shifts.map(slot))}`}` : ""}.`);
  else if (leaveTxt.includes("trasferta")) out.push(`${day} sei in trasferta${shifts.length ? `, ${shiftTxt}` : ""}.`);
  else if (shiftTxt) out.push(`${day} ${shiftTxt}.`);
  const permesso = leaves.find((l) => l.title.toLowerCase().startsWith("permesso"));
  if (permesso) out.push(`Hai un permesso${permesso.time ? ` ${slot(permesso)}` : ""}.`);

  // 2. arretrati e cose importanti
  if (x.overdue.length) out.push(`Ti è rimasto indietro ${q(x.overdue[0].title)}${x.overdue.length > 1 ? `, insieme ad altre ${x.overdue.length - 1} cose` : ""}: vale la pena sistemarlo.`);
  const open = x.tasks.filter((k) => k.status !== "fatta" && !k.history.includes(k.due ?? "") && !k.habit);
  const important = open.filter((k) => k.priority >= 2);
  if (important.length) out.push(`La cosa più importante da fare è ${q(important[0].title)}${important[0].time ? ` alle ${t(important[0].time)}` : ""}.`);

  // 3. appuntamenti con orario
  const timed = agenda.filter((e) => e.time).sort((a, b) => a.time.localeCompare(b.time));
  const timedTasks = open.filter((k) => k.time && k.priority < 2);
  const appts = [...timed.map((e) => ({ time: e.time, txt: `${q(e.title)}${e.detail?.startsWith("📍") ? ` (${e.detail.replace("📍 ", "").split(",")[0]})` : ""}` })), ...timedTasks.map((k) => ({ time: k.time, txt: q(k.title) + (k.location ? ` (${k.location.split(",")[0]})` : "") }))].sort((a, b) => a.time.localeCompare(b.time));
  if (appts.length === 1) out.push(`Alle ${t(appts[0].time)} hai ${appts[0].txt}.`);
  else if (appts.length > 1) out.push(`In agenda hai ${list(appts.slice(0, 4).map((a) => `alle ${t(a.time)} ${a.txt}`))}${appts.length > 4 ? `, più altri ${appts.length - 4} impegni` : ""}.`);
  const allDay = agenda.filter((e) => !e.time);
  if (allDay.length) out.push(`Ricorda anche ${list(allDay.slice(0, 3).map((e) => q(e.title)))}.`);

  // 4. cose da fare senza orario
  const free = open.filter((k) => !k.time && k.priority < 2);
  if (free.length) {
    const lastShift = shifts[shifts.length - 1];
    const when = lastShift?.end ? (Number(lastShift.end.slice(0, 2)) >= 17 ? "Dopo il lavoro" : "Nel pomeriggio") : "Durante la giornata";
    out.push(`${when} potrai dedicarti a ${list(free.slice(0, 3).map((k) => q(k.title)))}${free.length > 3 ? ` e ad altre ${free.length - 3} cose` : ""}.`);
  }
  const habits = x.tasks.filter((k) => k.habit && !k.history.includes(k.due ?? ""));
  if (habits.length) out.push(`Non dimenticare ${habits.length === 1 ? "l'abitudine" : "le abitudini"} ${list(habits.map((h) => q(h.title)))}.`);

  // 5. pacchi
  if (x.spedizioni.length === 1) {
    const p = x.spedizioni[0];
    out.push(p.stato === "da ritirare" ? `Il pacco di ${p.negozio} è pronto da ritirare.` : `Oggi dovrebbe arrivare il pacco di ${p.negozio}.`);
  } else if (x.spedizioni.length > 1) out.push(`Sono in arrivo ${x.spedizioni.length} pacchi, da ${list(x.spedizioni.map((p) => p.negozio))}.`);

  // 6. sport: prima i risultati di ieri e di stamattina, poi le partite di oggi
  const match = (p: string) => p.replace(" - ", "-");
  for (const s of x.sport.filter((s) => s.quando === "concluso")) {
    const when = s.giorno === "ieri" ? (s.sera ? "Ieri sera" : "Ieri") : "Oggi";
    // nomi al plurale all'americana (Bears, Lakers…): «i Bears hanno vinto»
    const pl = /[^s]s$/i.test(s.squadra);
    const who = pl ? `i ${s.squadra}` : s.squadra;
    const has = pl ? "hanno" : "ha";
    const opp = /[^s]s$/i.test(s.avversario) ? `i ${s.avversario}` : s.avversario;
    if (!s.punti) out.push(`${when} ${who} ${has} giocato contro ${opp}.`);
    else if (s.esito === "pareggio") out.push(`${when} ${who} ${has} pareggiato ${s.punti[0]}-${s.punti[1]} con ${opp}.`);
    else out.push(`${when} ${who} ${has} ${s.esito === "vinta" ? "vinto" : "perso"} ${s.punti[0]}-${s.punti[1]} ${s.in_casa ? "in casa contro" : "in trasferta contro"} ${opp}.`);
  }
  for (const s of x.sport.filter((s) => s.quando === "in corso"))
    out.push(`È in corso ${match(s.partita)}${s.risultato ? `: per ora ${s.risultato}` : ""}.`);
  for (const s of x.sport.filter((s) => s.quando === "oggi"))
    out.push(`Alle ${t(s.ora)} potrai seguire ${match(s.partita)}${s.tv ? ` su ${s.tv.split(/ \(|,| e /)[0]}` : ""}.`);

  // 7. cose su misura, in base a ciò che usa di più
  for (const p of x.perTe ?? []) out.push(p);

  // 8. giochi (il lunedì)
  if (x.giochi) {
    const g = x.giochi;
    if (g.vincitore === "Tu") out.push(`La scorsa settimana hai vinto la classifica dei giochi con ${g.punti} punti${g.partecipanti > 1 ? `, davanti ${g.partecipanti === 2 ? "all'altro giocatore" : `agli altri ${g.partecipanti - 1} giocatori`}` : ""}.`);
    else out.push(`La classifica dei giochi della scorsa settimana l'ha vinta ${g.vincitore} con ${g.punti} punti${g.tu ? `; tu sei arrivato ${g.tu}°` : ""}.`);
  }

  if (!out.length) out.push(`${day} non hai impegni in calendario: è una giornata libera.`);
  if (x.isToday) out.push(x.hour >= 18 ? "Buona serata!" : x.hour < 5 ? "Buona notte!" : "Buona giornata!");
  return out.map(cap).join(" ");
}
