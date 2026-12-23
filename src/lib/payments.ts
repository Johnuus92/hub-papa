import { agenda, iso, occurrences, parseIso } from "./agenda";
import { newId } from "./defaults";
import { isSubCategory, todayIso, txnTitle } from "./budget";
import type { Deadline, DeadlineCategory, HubState, PaymentPlan, Repeat, Transaction, TxnKind } from "./types";

/**
 * Calendario di abbonamenti e pagamenti del Budget.
 * Abbonamenti e pagamenti fissi sono normali scadenze (Deadline) con in più `plan`: così avvisi, agenda,
 * notifiche sul telefono e calendari collegati funzionano già. Quando un'occorrenza è pagata, nel budget
 * c'è un movimento con id fisso (txnId): due dispositivi non possono registrarla due volte.
 */

export type PayType = PaymentPlan["type"];
export type PayStatus = "pagato" | "scaduto" | "previsto";

export interface PayItem {
  key: string;
  date: string;
  title: string;
  amount: number | null; // euro; null = non noto (o in altra valuta)
  income: boolean;
  saving: boolean; // soldi messi da parte, non una spesa
  status: PayStatus;
  color: string;
  source: "scadenza" | "movimento" | "cedola";
  deadlineId?: string; // si può segnare come pagato
  auto?: boolean;
  discreet?: boolean; // scadenza fiscale generale: potrebbe non riguardare la persona
  note: string;
}

export interface Service {
  name: string;
  color: string;
  type: PayType;
  category: string; // id di categoria predefinita
  repeat: Repeat;
}
const sub = (name: string, color: string, category = "abbonamenti", repeat: Repeat = "mensile"): Service => ({ name, color, type: "abbonamento", category, repeat });
const bill = (name: string, color: string, category: string, repeat: Repeat): Service => ({ name, color, type: "pagamento", category, repeat });

const save = (name: string, color: string, category: string): Service => ({ name, color, type: "risparmio", category, repeat: "mensile" });

/** Scelte comuni già pronte: manca solo l'importo (i prezzi cambiano, li mette la persona). */
export const SERVICES: Service[] = [
  sub("Netflix", "#e50914"), sub("Amazon Prime", "#1399d6", "abbonamenti", "annuale"), sub("Disney+", "#113ccf"), sub("DAZN", "#3f4a1c"),
  sub("Sky", "#7b2ff7"), sub("NOW", "#00818a"), sub("Spotify", "#1db954"), sub("YouTube Premium", "#c4302b"),
  sub("iCloud+", "#3b82f6"), sub("Google One", "#f2a600"), sub("Audible", "#e88b00"), sub("Giornale", "#57534e"),
  sub("Palestra", "#db2777"),
  bill("Telefonino", "#0891b2", "bollette", "mensile"), bill("Internet casa", "#2563eb", "bollette", "mensile"),
  bill("Bolletta luce", "#ca8a04", "bollette", "bimestrale"), bill("Bolletta gas", "#ea580c", "bollette", "bimestrale"),
  bill("Bolletta acqua", "#0284c7", "bollette", "quadrimestrale"), bill("Mutuo", "#6a4ce2", "casa", "mensile"),
  bill("Affitto", "#7c3aed", "casa", "mensile"), bill("Condominio", "#a16207", "casa", "trimestrale"),
  bill("Assicurazione auto", "#0f766e", "assicurazioni", "annuale"), bill("Bollo auto", "#475569", "trasporti", "annuale"),
  bill("TARI", "#4d7c0f", "tasse", "annuale"),
  save("PAC", "#0d9488", "pac"), save("Fondo pensione", "#1d4ed8", "fondo-pensione"), save("Conto deposito", "#b45309", "conto-deposito"), save("Polizza vita", "#be185d", "polizze-vita"),
];

export const COLORS: Record<PayType, string> = { abbonamento: "#6a4ce2", pagamento: "#f47230", risparmio: "#0d9488", entrata: "#008a17" };
/** Categoria proposta quando si cambia tipo nel modulo. */
export const TYPE_CATEGORY: Record<PayType, string> = { abbonamento: "abbonamenti", pagamento: "altre-spese", risparmio: "investimenti", entrata: "altre-entrate" };
const CAT_OF: Record<DeadlineCategory, string> = { fisco: "tasse", casa: "casa", bollette: "bollette", auto: "trasporti", salute: "salute", altro: "altre-spese" };

export const payType = (d: Deadline): PayType => d.plan?.type ?? (d.kind === "incasso" ? "entrata" : "pagamento");
/** Che movimento diventa nel budget. */
export const payKind = (d: Pick<Deadline, "kind" | "plan">): TxnKind => (d.kind === "incasso" ? "entrata" : d.plan?.type === "risparmio" ? "risparmio" : "spesa");
export const typeKind = (t: PayType): TxnKind => (t === "entrata" || t === "risparmio" ? t : "spesa");
export const payColor = (d: Deadline) => d.plan?.color ?? COLORS[payType(d)];

/** Categoria in cui registrare la spesa: quella scelta, se esiste ancora, o la più vicina. */
export function payCategory(state: HubState, d: Pick<Deadline, "kind" | "category" | "plan">): string {
  const kind = payKind(d);
  const cats = state.budget.categories.filter((c) => c.kind === kind);
  for (const id of [d.plan?.categoryId, d.category && CAT_OF[d.category], kind === "entrata" ? "altre-entrate" : kind === "risparmio" ? "altri-risparmi" : "altre-spese"]) if (id && cats.some((c) => c.id === id)) return id;
  return cats[0]?.id ?? "";
}

/** Scadenze che sono pagamenti o incassi, senza quelle fiscali generali inserite dall'hub. */
export const payments = (state: HubState) => state.notifications.deadlines.filter((d) => d.kind !== "promemoria" && !d.preset);

export const ended = (d: Deadline, today = todayIso()) => (d.repeat === "no" ? d.date < today && d.done.includes(d.date) : !!d.until && !nextDate(d, today));

/** Prossima occorrenza da oggi in poi non ancora pagata. */
export function nextDate(d: Deadline, today = todayIso()): string | null {
  const t = parseIso(today);
  return occ(d, today, iso(new Date(t.getFullYear() + 3, t.getMonth(), t.getDate(), 12))).find((x) => !d.done.includes(x) && !d.skip?.includes(x)) ?? null;
}

const PER_YEAR: Record<Repeat, number> = { no: 0, settimanale: 52, mensile: 12, bimestrale: 6, trimestrale: 4, quadrimestrale: 3, semestrale: 2, annuale: 1, biennale: 0.5 };
/** Quanto costa in un anno (0 se non si ripete o l'importo non è noto). */
export const yearly = (d: Deadline) => (d.amount ?? 0) * PER_YEAR[d.repeat];

/** Occorrenze tra due giorni interi (l'ora legale sposta di un'ora quelle settimanali). */
const occ = (d: Deadline, from: string, to: string) => occurrences(d, new Date(`${from}T00:00:00`), new Date(`${to}T23:59:59`));
const dayBefore = (day: string) => iso(new Date(parseIso(day).getTime() - 86400000));

const TXN = "dl:";
export const txnId = (deadlineId: string, date: string) => `${TXN}${deadlineId}:${date}`;

/** Tutti i pagamenti e gli incassi tra due giorni (inclusi). */
export function payItems(state: HubState, from: string, to: string, today = todayIso()): PayItem[] {
  const out: PayItem[] = [];
  const txns = new Map(state.budget.transactions.map((t) => [t.id, t]));
  const cats = new Map(state.budget.categories.map((c) => [c.id, c.name]));
  const byId = new Map(state.notifications.deadlines.map((d) => [d.id, d]));
  const used = new Set<string>();

  for (const i of agenda(state, new Date(`${from}T00:00:00`), new Date(`${to}T23:59:59`))) {
    if (i.source === "cedola") {
      const asset = state.portfolios.assets.find((a) => a.id === i.refId);
      const eur = !asset || asset.currency === "EUR";
      out.push({ key: i.key, date: i.date, title: i.title, amount: eur ? i.amount : null, income: true, saving: false, status: i.date < today ? "pagato" : "previsto", color: "#008a17", source: "cedola", note: eur ? "Lorda" : `Lorda, in ${asset!.currency}` });
      continue;
    }
    const d = i.key.startsWith("s:") ? byId.get(i.refId) : undefined;
    if (!d || d.kind === "promemoria") continue;
    const t = txns.get(txnId(d.id, i.date));
    if (t) used.add(t.id);
    out.push({
      key: i.key, date: i.date, title: d.title, amount: t?.amount ?? d.amount, income: d.kind === "incasso", saving: (t?.kind ?? payKind(d)) === "risparmio",
      status: i.done ? "pagato" : i.date < today ? "scaduto" : "previsto",
      color: payColor(d), source: "scadenza", deadlineId: d.id, auto: d.plan?.auto, discreet: !!d.preset, note: d.note,
    });
  }

  for (const t of state.budget.transactions) {
    // movimenti futuri scritti a mano, e pagamenti già registrati di abbonamenti poi modificati o eliminati
    if (t.date < from || t.date > to || used.has(t.id) || !(t.date > today || t.id.startsWith(TXN))) continue;
    // pagato in anticipo: il movimento è di un altro giorno, ma l'occorrenza è già nel suo mese
    const m = /^dl:(.+):(\d{4}-\d{2}-\d{2})$/.exec(t.id);
    const d = m ? byId.get(m[1]) : undefined;
    if (m && d && occ(d, m[2], m[2]).length) continue;
    const income = t.kind === "entrata";
    out.push({ key: t.id, date: t.date, title: txnTitle(t, cats.get(t.categoryId)), amount: t.amount, income, saving: t.kind === "risparmio", status: m ? "pagato" : "previsto", color: COLORS[t.kind === "spesa" ? "pagamento" : t.kind], source: "movimento", note: cats.get(t.categoryId) ?? "" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (b.amount ?? 0) - (a.amount ?? 0));
}

export const monthRange = (ym: string): [string, string] => {
  const [y, m] = ym.split("-").map(Number);
  return [`${ym}-01`, iso(new Date(y, m, 0, 12))];
};

/** Pagamenti non segnati negli ultimi 30 giorni (come nelle Notifiche). */
export function overdue(state: HubState, today = todayIso()): PayItem[] {
  const t = parseIso(today);
  return payItems(state, iso(new Date(t.getTime() - 30 * 86400000)), dayBefore(today), today).filter((i) => i.status === "scaduto" && !i.discreet && !i.auto);
}

/** «Pagato», «Ricevuto» o «Versato». */
export const doneWord = (i: Pick<PayItem, "income" | "saving">) => (i.income ? "Ricevuto" : i.saving ? "Versato" : "Pagato");

/** Totali del mese; i risparmi stanno a parte, perché non sono spese. */
export function monthTotals(items: PayItem[]) {
  const out = { paid: 0, due: 0, income: 0, saved: 0, toSave: 0, unknown: 0 };
  for (const i of items) {
    if (i.discreet && i.amount == null) continue;
    if (i.amount == null) out.unknown += i.income ? 0 : 1;
    else if (i.income) out.income += i.amount;
    else if (i.saving) out[i.status === "pagato" ? "saved" : "toSave"] += i.amount;
    else if (i.status === "pagato") out.paid += i.amount;
    else out.due += i.amount;
  }
  return out;
}

const patchDeadline = (s: HubState, id: string, fn: (d: Deadline) => Deadline): HubState => ({
  ...s,
  notifications: { ...s.notifications, deadlines: s.notifications.deadlines.map((d) => (d.id === id ? fn(d) : d)) },
});

/** Segna pagata un'occorrenza e, se l'importo è noto, la registra nei movimenti del budget. */
export function payOccurrence(state: HubState, id: string, date: string, amount?: number | null, today = todayIso()): HubState {
  const d = state.notifications.deadlines.find((x) => x.id === id);
  if (!d) return state;
  const s = patchDeadline(state, id, (x) => (x.done.includes(date) ? x : { ...x, done: [...x.done, date].slice(-200) }));
  const a = amount ?? d.amount;
  if (!a || a <= 0) return s;
  const categoryId = payCategory(state, d);
  const t: Transaction = {
    id: txnId(id, date), date: date < today ? date : today, kind: payKind(d),
    categoryId, amount: Math.round(a * 100) / 100, name: d.title, note: "", remindDays: null,
  };
  return { ...s, budget: { ...s.budget, transactions: [...s.budget.transactions.filter((x) => x.id !== t.id), t] } };
}

const fold = (x: string) => x.trim().toLowerCase();

/** Nomi da proporre per un abbonamento: prima i propri, poi quelli comuni. */
export function subNames(state: HubState): string[] {
  const subs = new Set(state.budget.categories.filter(isSubCategory).map((c) => c.id));
  const mine = [...payments(state).filter((d) => payType(d) === "abbonamento").map((d) => d.title), ...state.budget.transactions.flatMap((t) => (t.name && subs.has(t.categoryId) ? [t.name] : []))];
  const seen = new Set<string>();
  return [...mine, ...SERVICES.filter((x) => x.type === "abbonamento").map((x) => x.name)].filter((x) => !seen.has(fold(x)) && !!seen.add(fold(x)));
}

/** Nomi da proporre in una categoria: quelli già usati lì, i pagamenti fissi e, per gli abbonamenti, i servizi comuni. */
export function txnNames(state: HubState, categoryId: string): string[] {
  const cat = state.budget.categories.find((c) => c.id === categoryId);
  if (isSubCategory(cat)) return subNames(state);
  const used = state.budget.transactions.filter((t) => t.name && t.categoryId === categoryId).sort((a, b) => b.date.localeCompare(a.date)).map((t) => t.name!);
  const seen = new Set<string>();
  return [...payments(state).filter((d) => payCategory(state, d) === categoryId).map((d) => d.title), ...used].filter((x) => !seen.has(fold(x)) && !!seen.add(fold(x)));
}

/** Riconosce un abbonamento scritto al volo («netflix», «abbonamento palestra») e la categoria in cui va. */
export function subOf(state: HubState, text: string): { categoryId: string; name: string } | null {
  const cat = state.budget.categories.find(isSubCategory);
  if (!cat) return null;
  const words = (x: string) => ` ${fold(x).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const t = words(text);
  const known = subNames(state).find((n) => words(n).trim() && t.includes(words(n)));
  if (known) return { categoryId: cat.id, name: known };
  const m = /^\s*abbonamento\s+(.+)$/i.exec(text);
  return m ? { categoryId: cat.id, name: m[1].trim() } : null;
}

/**
 * Registra un movimento scritto a mano. Se ha il nome di un abbonamento o pagamento già nel calendario, con un pagamento ancora da segnare
 * a meno di una settimana di distanza, vale come quel pagamento: altrimenti l'addebito automatico lo conterebbe due volte.
 */
export function addTransaction(state: HubState, t: Transaction, today = todayIso()): HubState {
  if (t.name && t.date <= today) {
    const at = parseIso(t.date).getTime();
    const gap = (x: string) => Math.abs(parseIso(x).getTime() - at);
    for (const d of payments(state)) {
      if ((d.kind === "incasso") !== (t.kind === "entrata") || fold(d.title) !== fold(t.name)) continue;
      const date = occ(d, iso(new Date(at - 7 * 86400000)), iso(new Date(at + 7 * 86400000))).filter((x) => !d.done.includes(x) && !d.skip?.includes(x)).sort((a, b) => gap(a) - gap(b))[0];
      if (!date) continue;
      const s = payOccurrence(state, d.id, date, t.amount, today);
      const id = txnId(d.id, date);
      return { ...s, budget: { ...s.budget, transactions: s.budget.transactions.map((x) => (x.id === id ? { ...t, id, remindDays: null } : x)) } };
    }
  }
  return { ...state, budget: { ...state.budget, transactions: [...state.budget.transactions, t] } };
}

/** Salva le modifiche a un movimento (l'id resta: se viene dal calendario, lì l'importo si aggiorna). */
export function updateTransaction(state: HubState, t: Transaction): HubState {
  const old = state.budget.transactions.find((x) => x.id === t.id);
  if (!old) return state;
  const s = { ...state, budget: { ...state.budget, transactions: state.budget.transactions.map((x) => (x.id === t.id ? t : x)) } };
  if (old.date === t.date && old.remindDays === t.remindDays) return s;
  // data o avviso cambiati: l'avviso già dato valeva per quelli di prima
  const key = `b:${t.id}`;
  const n = state.notifications;
  return { ...s, notifications: { ...n, notified: n.notified.filter((x) => x !== key), dismissed: n.dismissed.filter((x) => x !== key) } };
}

/** Annulla «Pagato»: torna da pagare e il movimento sparisce dal budget. */
export function unpayOccurrence(state: HubState, id: string, date: string): HubState {
  const s = patchDeadline(state, id, (x) => ({ ...x, done: x.done.filter((y) => y !== date) }));
  return { ...s, budget: { ...s.budget, transactions: s.budget.transactions.filter((t) => t.id !== txnId(id, date)) } };
}

/** Registra gli addebiti automatici dei giorni passati (dal giorno dopo, così l'avviso del giorno resta). */
export function settleAuto(state: HubState, today = todayIso()): HubState {
  let s = state;
  const yesterday = dayBefore(today);
  for (const d of state.notifications.deadlines) {
    if (!d.plan?.auto || !d.amount) continue;
    for (const date of occ(d, d.plan.since, yesterday)) if (!d.done.includes(date) && !d.skip?.includes(date)) s = payOccurrence(s, d.id, date, null, today);
  }
  return s;
}

export interface PayDraft {
  type: PayType;
  title: string;
  color: string;
  amount: number | null;
  date: string; // prossimo pagamento
  repeat: Repeat;
  remindDays: number;
  categoryId: string;
  auto: boolean;
  until: string; // "" = finché non lo disdico
  note: string;
}

export function draftOf(state: HubState, d: Deadline, today = todayIso()): PayDraft {
  return {
    type: payType(d), title: d.title, color: payColor(d), amount: d.amount, date: nextDate(d, today) ?? d.date, repeat: d.repeat, remindDays: d.remindDays,
    categoryId: payCategory(state, d), auto: !!d.plan?.auto, until: d.until ?? "", note: d.note,
  };
}

export function emptyDraft(today = todayIso()): PayDraft {
  return { type: "abbonamento", title: "", color: COLORS.abbonamento, amount: null, date: today, repeat: "mensile", remindDays: 1, categoryId: "abbonamenti", auto: true, until: "", note: "" };
}

/** Bozza da una scelta già pronta. Gli abbonamenti e i versamenti di solito si addebitano da soli; per quelli annuali avviso una settimana prima. */
export const fromService = (x: Service, prev: PayDraft): PayDraft => ({ ...prev, type: x.type, title: x.name, color: x.color, categoryId: x.category, repeat: x.repeat, remindDays: x.repeat === "annuale" ? 7 : x.type === "abbonamento" ? 1 : 3, auto: x.type !== "pagamento" });

export function saveDraft(state: HubState, f: PayDraft, edit?: Deadline, today = todayIso()): HubState {
  const kind: Deadline["kind"] = f.type === "entrata" ? "incasso" : "pagamento";
  const before = edit && draftOf(state, edit, today);
  const moved = !before || before.date !== f.date || before.repeat !== f.repeat;
  const auto = f.auto && !!f.amount;
  const d: Deadline = {
    ...(edit ?? { id: newId(), time: "", done: [] }),
    title: f.title.trim(), kind, amount: f.amount,
    date: moved ? f.date : edit!.date,
    repeat: f.repeat, remindDays: f.remindDays, note: f.note.trim(),
    until: f.repeat !== "no" && f.until ? f.until : undefined,
    plan: { type: f.type, color: f.color, categoryId: f.categoryId, auto, since: auto && edit?.plan?.auto ? edit.plan.since : today },
  };
  // data d'inizio nel passato: le volte già trascorse non sono «scadute» e non entrano nel budget
  if (moved && d.repeat !== "no" && d.date < today) {
    const past = occ(d, d.date, dayBefore(today));
    d.done = [...new Set([...d.done, ...past])].slice(-200);
  }
  const list = state.notifications.deadlines;
  return { ...state, notifications: { ...state.notifications, deadlines: edit ? list.map((x) => (x.id === d.id ? d : x)) : [...list, d] } };
}

/** Disdetto: da oggi non si ripete più, ma lo storico resta. */
export const stopPayment = (s: HubState, id: string, today = todayIso()) => patchDeadline(s, id, (d) => ({ ...d, until: dayBefore(today) }));
export const resumePayment = (s: HubState, id: string, today = todayIso()) =>
  patchDeadline(s, id, (d) => {
    const r: Deadline = { ...d, until: undefined, ...(d.plan ? { plan: { ...d.plan, since: today } } : {}) };
    // i mesi in cui era disdetto non sono da pagare
    const gap = d.until ? occ(r, d.until, dayBefore(today)).filter((x) => x > d.until!) : [];
    return { ...r, skip: [...new Set([...(d.skip ?? []), ...gap])] };
  });
export const removePayment = (s: HubState, id: string): HubState => ({ ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.filter((d) => d.id !== id) } });
