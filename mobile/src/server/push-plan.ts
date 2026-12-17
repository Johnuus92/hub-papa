import { agenda, type AgendaItem } from "@/lib/agenda";
import { formatEur } from "@/lib/budget";
import { DEFAULT_STATE } from "@/lib/defaults";
import { tvFor } from "@/lib/sport";
import type { HubState } from "@/lib/types";
import { DEFAULT_HOUR, type PushCat, type PushPrefs } from "@m/system/push-cats";

/**
 * Decide quali notifiche spedire adesso a un utente, partendo dal suo stato dell'hub
 * (lo stesso che usano app web e app iPhone). Funzioni pure: niente rete, niente database.
 * Ogni avviso ha un «momento» preciso; si spedisce se quel momento è caduto negli ultimi minuti
 * e non è già stato spedito (la chiave finisce in push_sent).
 */

export interface Note {
  key: string;
  cat: PushCat;
  title: string;
  body: string;
  url: string;
}

/** Finestra entro cui un avviso «scaduto» si spedisce ancora (se un giro salta). */
export const GRACE = 15 * 60 * 1000;

/** Completa uno stato salvato con i valori predefiniti (stati vecchi possono non avere tutte le parti). */
export function fillState(saved: Partial<HubState> | null | undefined): HubState {
  const s = saved ?? {};
  const D = DEFAULT_STATE;
  return {
    ...D,
    ...s,
    settings: { ...D.settings, ...(s.settings ?? {}) },
    budget: { categories: s.budget?.categories ?? D.budget.categories, transactions: s.budget?.transactions ?? [] },
    media: { ...D.media, ...(s.media ?? {}) },
    notifications: { ...D.notifications, ...(s.notifications ?? {}) },
    shared: { ...D.shared, ...(s.shared ?? {}) },
    work: { ...D.work, ...(s.work ?? {}) },
    job: { ...D.job, ...(s.job ?? {}) },
    sport: { ...D.sport, ...(s.sport ?? {}) },
    portfolios: { ...D.portfolios, ...(s.portfolios ?? {}) },
  } as HubState;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Istante di una data e ora locali (il server gira con il fuso di Roma). */
const at = (date: string, hh: number, mm = 0) => new Date(`${date}T${pad(hh)}:${pad(mm)}:00`).getTime();
const atTime = (date: string, time: string) => {
  const [h, m] = time.split(":").map(Number);
  return at(date, h || 0, m || 0);
};
const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function dayLabel(date: string, now: number) {
  const today = new Date(now);
  const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (date === iso(today)) return "Oggi";
  if (date === iso(new Date(now + 86400000))) return "Domani";
  const s = new Date(`${date}T12:00:00`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function catOf(i: AgendaItem): PushCat {
  if (i.holiday) return "feste";
  if (i.source === "cedola" || i.source === "budget") return "soldi";
  if (i.key.startsWith("t:")) return "attivita";
  if (i.discreet) return "casa";
  return "eventi";
}

function bodyOf(i: AgendaItem, now: number, lead?: string) {
  const amount = i.amount != null ? `${i.sign < 0 ? "−" : i.sign > 0 ? "+" : ""}${formatEur(i.amount)}` : "";
  return [lead ?? dayLabel(i.date, now) + (i.time ? ` alle ${i.time}` : ""), amount, i.location, i.note && !i.holiday ? i.note : i.holiday ? i.note : ""]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 180);
}

/** Avvisi dell'agenda (eventi, attività, scadenze, cedole, festività) e partite in arrivo. */
export function planAgenda(raw: Partial<HubState>, prefs: PushPrefs, now: number, on: (c: PushCat) => boolean): Note[] {
  const s = fillState(raw);
  const hour = prefs.hour ?? DEFAULT_HOUR;
  const out: Note[] = [];
  const due = (t: number) => t <= now && t > now - GRACE;

  let items: AgendaItem[] = [];
  try {
    items = agenda(s, new Date(now - 2 * 86400000), new Date(now + 120 * 86400000));
  } catch {
    items = [];
  }
  for (const i of items) {
    if (i.done || i.sport || i.remindDays == null) continue;
    const cat = catOf(i);
    if (!on(cat)) continue;
    const url = cat === "attivita" ? "/attivita" : cat === "soldi" && i.source === "cedola" ? "/portafogli" : "/notifiche";
    // attività con orario e avviso in minuti: esattamente a quell'ora
    if (i.remindMin != null && i.time) {
      const t = atTime(i.date, i.time) - i.remindMin * 60000;
      if (due(t)) out.push({ key: `${i.key}:m`, cat, title: i.title, body: bodyOf(i, now, i.remindMin ? `Tra ${i.remindMin < 60 ? `${i.remindMin} minuti` : `${Math.round(i.remindMin / 60)} ore`} (alle ${i.time})` : `Adesso, alle ${i.time}`), url });
      continue;
    }
    // avviso del giorno, all'ora scelta (se l'evento è prima di quell'ora, un'ora prima dell'evento)
    let t = at(shift(i.date, i.remindDays), hour);
    if (i.remindDays === 0 && i.time) t = Math.min(t, atTime(i.date, i.time) - 60 * 60000);
    if (due(t)) out.push({ key: `${i.key}:g`, cat, title: i.title, body: bodyOf(i, now), url });
    // eventi con orario: anche 15 minuti prima
    if (i.time && !i.key.startsWith("t:") && cat !== "feste") {
      const t15 = atTime(i.date, i.time) - 15 * 60000;
      if (due(t15)) out.push({ key: `${i.key}:15`, cat, title: i.title, body: bodyOf(i, now, `Tra 15 minuti, alle ${i.time}`), url });
    }
  }

  if (on("partite"))
    for (const f of s.sport.fixtures ?? []) {
      if (f.completed) continue;
      const t = new Date(f.date).getTime() - 30 * 60000;
      if (!due(t)) continue;
      const hhmm = new Date(f.date).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
      const tv = tvFor(s, f.league);
      out.push({ key: `sp-pre:${f.id}`, cat: "partite", title: `Tra poco: ${f.title}`, body: [`Alle ${hhmm}`, f.competition, tv && `In TV: ${tv}`].filter(Boolean).join(" · "), url: "/sport" });
    }
  return out;
}

/* ---------------- Partite seguite in diretta (campanelle e squadre preferite) ---------------- */

export const fold = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const SPORT_OF: Record<string, string> = { soccer: "calcio", basketball: "basket", football: "football-americano", hockey: "hockey", baseball: "baseball" };

/** Cosa segue un utente: id, nomi delle squadre e leghe ESPN in cui cercarle (come le campanelle dell'app). */
export function watchList(raw: Partial<HubState>) {
  const s = fillState(raw);
  const ids = new Set<string>();
  const names = new Set<string>();
  const sports = new Set<string>();
  const leagues = new Set<string>();
  const addId = (id: string) => {
    ids.add(id);
    const m = id.match(/^e:([^:]+):/);
    if (m) leagues.add(m[1]);
  };
  for (const b of s.sport.bells ?? []) {
    addId(b.id);
    sports.add(b.sport);
  }
  if (s.sport.liveFavs !== false) {
    for (const f of s.sport.favs ?? [])
      if (f.kind === "team") {
        addId(f.id);
        names.add(fold(f.name));
        sports.add(f.sport);
      }
    for (const t of s.sport.teams ?? []) {
      names.add(fold(t.name));
      sports.add(SPORT_OF[t.sport] ?? "calcio");
      if (t.league) leagues.add(t.league);
    }
  }
  names.delete("");
  return { ids, names, sports: [...sports], leagues: [...leagues] };
}

export interface LiveEv {
  id: string; // e:lega:id
  league: string;
  sport: string; // chiave dell'hub (calcio, basket…)
  state: "pre" | "in" | "post";
  status: string;
  date: string;
  comp: string;
  home: { id: string; name: string; score?: string };
  away: { id: string; name: string; score?: string };
}
export type LiveMemo = Record<string, { s: LiveEv["state"]; sc: string; t: number }>;

export function followed(e: LiveEv, w: ReturnType<typeof watchList>) {
  return w.ids.has(e.id) || w.ids.has(e.home.id) || w.ids.has(e.away.id) || w.names.has(fold(e.home.name)) || w.names.has(fold(e.away.name));
}

/** Avvisi su una partita, confrontando il suo stato con quello del giro precedente. */
export function liveNotes(e: LiveEv, prev: LiveMemo[string] | undefined, now: number): Note[] {
  const out: Note[] = [];
  const name = `${e.home.name} – ${e.away.name}`;
  const url = `/sport/partita?id=${encodeURIComponent(e.id)}`;
  const t = new Date(e.date).getTime();
  const note = (key: string, title: string, body: string) => out.push({ key, cat: "live", title, body, url });
  if (e.state === "pre" && t > now && t - now <= 15 * 60000) note(`spb-pre:${e.id}`, `Tra poco: ${name}`, `${e.comp} · alle ${new Date(t).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`);
  if (!prev) return out;
  if (prev.s === "pre" && e.state === "in") note(`spb-start:${e.id}`, `Iniziata: ${name}`, e.comp);
  const [ph, pa] = prev.sc.split("-").map((x) => Number(x) || 0);
  const [h, a] = [Number(e.home.score) || 0, Number(e.away.score) || 0];
  if (e.state === "in" && e.sport === "calcio" && h + a > ph + pa) {
    const who = h > ph ? e.home.name : e.away.name;
    note(`spb-gol:${e.id}:${h}-${a}`, `Gol: ${who}!`, `${e.home.name} ${h} - ${a} ${e.away.name} · ${e.status}`);
  }
  if (prev.s !== "post" && e.state === "post") note(`spb-end:${e.id}`, `${e.status}: ${e.home.name} ${e.home.score ?? ""} - ${e.away.score ?? ""} ${e.away.name}`, e.comp);
  return out;
}

/* ---------------- Chat, scacchi, lista della spesa ---------------- */

export interface ChatRow { id: number; room: string; user_id: string; name: string; body: string }
export interface ChessRow { id: string; white: string; black: string; created_by: string; status: string; fen: string; n: number; result: string | null }
export interface ItemRow { id: string; text: string; qty: string; added_by: string; added_uid: string; title: string; owner: string; members: string[] }

/** Messaggi: a chi vanno (stanza «tutti»: a tutti tranne chi scrive; privata: all'altro). */
export function chatNotes(rows: ChatRow[], users: string[], names: Record<string, string>): Map<string, Note[]> {
  const out = new Map<string, Note[]>();
  const add = (u: string, n: Note) => out.set(u, [...(out.get(u) ?? []), n]);
  for (const m of rows) {
    const who = m.name || names[m.user_id] || "Qualcuno";
    const to = m.room === "tutti" ? users.filter((u) => u !== m.user_id) : m.room.startsWith("dm:") ? m.room.slice(3).split(":").filter((u) => u !== m.user_id) : [];
    const title = m.room === "tutti" ? `${who} · Tutti` : who;
    const roomTitle = m.room === "tutti" ? "Tutti" : who;
    for (const u of to) if (users.includes(u)) add(u, { key: `ch:${m.id}`, cat: "chat", title, body: m.body.slice(0, 180), url: `/chat/stanza?r=${encodeURIComponent(m.room)}&t=${encodeURIComponent(roomTitle)}` });
  }
  return out;
}

export function chessNotes(rows: ChessRow[], names: Record<string, string>): Map<string, Note[]> {
  const out = new Map<string, Note[]>();
  const add = (u: string, n: Note) => out.set(u, [...(out.get(u) ?? []), n]);
  const url = "/giochi/scacchi";
  for (const g of rows) {
    const other = (u: string) => names[u === g.white ? g.black : g.white] || "l'avversario";
    if (g.status === "invito") {
      const to = g.created_by === g.white ? g.black : g.white;
      add(to, { key: `sc:${g.id}:invito`, cat: "scacchi", title: "Sfida a scacchi", body: `${names[g.created_by] || "Qualcuno"} ti sfida a una partita`, url });
    } else if (g.status === "in-corso") {
      const toMove = g.fen.split(" ")[1] === "b" ? g.black : g.white;
      add(toMove, { key: `sc:${g.id}:${g.n}`, cat: "scacchi", title: "Scacchi: tocca a te", body: g.n ? `${other(toMove)} ha mosso` : `${other(toMove)} ha accettato la sfida`, url });
    } else if (g.status === "finita") {
      for (const u of [g.white, g.black]) add(u, { key: `sc:${g.id}:fine`, cat: "scacchi", title: "Partita a scacchi finita", body: g.result ? `Con ${other(u)} · ${g.result}` : `Con ${other(u)}`, url });
    }
  }
  return out;
}

/** Articoli aggiunti alla spesa: una notifica per lista e persona, con l'elenco delle cose aggiunte. */
export function listNotes(rows: ItemRow[], names: Record<string, string>): Map<string, Note[]> {
  const groups = new Map<string, ItemRow[]>(); // destinatario|lista|chi → articoli
  for (const it of rows) {
    for (const u of new Set([it.owner, ...(it.members ?? [])])) {
      if (!u || u === it.added_uid) continue;
      const k = `${u}|${it.title}|${it.added_uid}`;
      groups.set(k, [...(groups.get(k) ?? []), it]);
    }
  }
  const out = new Map<string, Note[]>();
  for (const [k, items] of groups) {
    const [u, title] = k.split("|");
    const who = items[0].added_by || names[items[0].added_uid] || "Qualcuno";
    const what = items.map((i) => (i.qty ? `${i.text} (${i.qty})` : i.text));
    const body = what.length === 1 ? `${who} ha aggiunto ${what[0]}` : `${who} ha aggiunto ${what.length} articoli: ${what.slice(0, 6).join(", ")}${what.length > 6 ? "…" : ""}`;
    out.set(u, [...(out.get(u) ?? []), { key: `ls:${items.map((i) => i.id).sort().join(",")}`.slice(0, 200), cat: "spesa", title: !title || title.toLowerCase() === "spesa" ? "Lista della spesa" : `Spesa · ${title}`, body, url: "/spesa" }]);
  }
  return out;
}
