"use client";

import { addTransaction, subOf } from "@/lib/payments";
import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, CalendarDays, CalendarPlus, Clock, Euro, FileText, Globe, ListChecks, type LucideIcon, MapPin, Mic, Newspaper, PiggyBank, PlaySquare, Search, ShoppingCart, SquareCheckBig, StickyNote, Timer, TrendingUp, User, UserPlus, Wallet } from "lucide-react";
import { parseQuick, splitMany, type Quick, type QuickKind } from "@/lib/quick";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { newTask, todayIso } from "@/lib/work";
import { webTargets } from "@/lib/websearch";
import { useProfiles } from "@/lib/people";
import { useShopping, type Shopping } from "@/lib/shopping/useShopping";
import type { Profile } from "@/lib/chat";
import { recorded } from "@/lib/budget";
import type { HubState, TxnKind } from "@/lib/types";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { Row as Cell, Section } from "@m/ui/kit";
import { toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";
import { openExternal } from "@m/system/device";

const PAGES: [string, string][] = [
  ["/", "Oggi"], ["/calendario", "Calendario"], ["/attivita", "Attività"], ["/abitudini", "Abitudini da spuntare ogni giorno"], ["/andamento", "Andamento: com'è andata la settimana"], ["/note", "Note"], ["/notifiche", "Notifiche"],
  ["/borsa", "Borsa e analisi tecnica"], ["/portafogli", "Portafogli"], ["/budget", "Budget familiare"], ["/notizie", "Notizie"],
  ["/video", "Video"], ["/ascolta", "Podcast, audiolibri e Spotify"], ["/radio", "Radio"], ["/posta", "Posta"], ["/spesa", "Lista della spesa"], ["/spedizioni", "Spedizioni"], ["/salute", "Salute: passi, sonno, cuore"], ["/sport", "Sport: partite e dove vederle"], ["/giochi", "Giochi del giorno"], ["/giochi/scacchi", "Scacchi"], ["/chat", "Chat e WhatsApp"], ["/impostazioni", "Impostazioni"],
  ["/impostazioni/sezione?s=scadenze", "Impostazioni › Scadenze automatiche"], ["/impostazioni/sezione?s=riquadri", "Impostazioni › Pagina Oggi"], ["/impostazioni/sezione?s=schede", "Impostazioni › Barra in basso"],
  ["/notifiche", "Casa e fisco (scadenze, bollette)"], ["/lavoro", "Ferie e permessi"], ["/pagine", "Pagine personali"],
  ["/impostazioni/sezione?s=lavoro", "Impostazioni › Lavoro e orario"], ["/impostazioni/sezione?s=menu", "Impostazioni › Sezioni"], ["/impostazioni/sezione?s=spotify", "Impostazioni › Spotify"],
];
const KIND: Record<QuickKind, { label: string; Icon: LucideIcon }> = {
  attivita: { label: "Attività", Icon: SquareCheckBig }, evento: { label: "Evento", Icon: CalendarPlus }, nota: { label: "Nota", Icon: StickyNote },
  spesa: { label: "Spesa", Icon: Wallet }, entrata: { label: "Entrata", Icon: Wallet }, risparmio: { label: "Risparmio", Icon: PiggyBank }, pagamento: { label: "Scadenza", Icon: CalendarPlus },
  compra: { label: "Lista della spesa", Icon: ShoppingCart }, ferie: { label: "Ferie", Icon: CalendarPlus }, permesso: { label: "Permesso", Icon: CalendarPlus },
};
interface R { key: string; label: string; hint?: string; Icon: LucideIcon; run: () => void; create?: boolean; web?: boolean }
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fmtDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
const withWho = (p: Quick) => (p.people.length ? `, con ${p.people.map((x) => x.name.split(" ")[0]).join(", ")}` : "");

/** «Cerca o crea»: cerca in tutto l'hub oppure crea attività, eventi, note, spese… scrivendo o dettando una frase. */
export default function QuickSearch({ route }: { route: Route }) {
  const { state, update } = useHub();
  const nav = useNav();
  const [q, setQ] = useState("");
  const { profiles } = useProfiles();
  const shop = useShopping();
  const parsed = useMemo(() => parseQuick(q, profiles), [q, profiles]);
  const go = (href: string) => nav.push(href);
  const done = (msg: string, href?: string) => { toast(msg); setQ(""); if (href) nav.replace(href); else nav.pop(); };
  const rows = useMemo(() => buildRows(q, parsed, state, { shop, update, go, done, profiles, setQ }), [q, parsed, state, update, shop, profiles]); // eslint-disable-line react-hooks/exhaustive-deps -- go/done stabili nell'uso
  const creating = rows.filter((r) => r.create);
  const found = rows.filter((r) => !r.create && !r.web);
  const web = rows.filter((r) => r.web);
  const crea = !!route.query.crea;
  return (
    <Screen title={crea ? "Crea" : "Cerca"} large={false}
      header={
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchInput value={q} onChange={setQ} onSubmit={() => rows[0]?.run()} placeholder={crea ? "es. dentista venerdì alle 10" : "Cerca o crea qualsiasi cosa"} />
          </div>
          <Dictate onText={(t) => setQ((v) => (v.trim() ? v.trim() + " " : "") + t)} />
        </div>
      }>
      {(parsed.kind || parsed.date || parsed.time || parsed.amount != null || parsed.people.length > 0 || parsed.place) && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3 t-sub">
          {parsed.kind && <span className="rounded-full bg-tint px-2.5 py-0.5 font-semibold text-white">{KIND[parsed.kind].label}</span>}
          {parsed.date && <Chip><CalendarDays size={13} /> {fmtDate(parsed.date)}{parsed.endDate ? ` → ${fmtDate(parsed.endDate)}` : ""}</Chip>}
          {parsed.time && <Chip><Clock size={13} /> {parsed.time}{parsed.endTime ? `–${parsed.endTime}` : ""}</Chip>}
          {parsed.place && <Chip><MapPin size={13} /> {parsed.place}</Chip>}
          {parsed.people.map((x) => <Chip key={x.user_id}><User size={13} /> {x.name}</Chip>)}
          {parsed.amount != null && <Chip><Euro size={13} /> {parsed.amount.toLocaleString("it-IT", { style: "currency", currency: "EUR" })}</Chip>}
        </div>
      )}
      {creating.length > 0 && <Section header="Crea">{creating.map((r) => <Cell key={r.key} icon={r.Icon} iconBg="var(--ios-tint)" title={<span className="font-medium">{r.label}</span>} value={r.hint} multiline onPress={r.run} />)}</Section>}
      {found.length > 0 && <Section header={q.trim() ? "Nell'hub" : "Vai a"}>{found.map((r) => <Cell key={r.key} icon={r.Icon} iconBg="#8e8e93" title={r.label} value={r.hint} chevron onPress={r.run} />)}</Section>}
      {web.length > 0 && <Section header="Sul web">{web.map((r) => <Cell key={r.key} icon={r.Icon} iconBg="#007aff" title={r.label} onPress={r.run} />)}</Section>}
      {!q.trim() && (
        <Section header="Esempi" footer="Inizia con attività, evento, nota, compra, spesa, entrata, risparmio, scadenza, ferie o «cerca» (sul web). Per più cose insieme separale con il punto e virgola o dì «poi».">
          {["dentista venerdì alle 10", "evento cena sabato dalle 20 alle 23 in via Roma 5", "compra latte, pane, 6 uova", "spesa 25 benzina", "ferie dal 27 al 30 dicembre"].map((x) => (
            <Cell key={x} title={<span className="text-tint">{x}</span>} onPress={() => setQ(x)} />
          ))}
        </Section>
      )}
    </Screen>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="flex items-center gap-1 rounded-full bg-ios-cell px-2.5 py-0.5">{children}</span>;
}

function SearchInput({ value, onChange, onSubmit, placeholder }: { value: string; onChange: (v: string) => void; onSubmit: () => void; placeholder: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { const t = setTimeout(() => ref.current?.focus(), 380); return () => clearTimeout(t); }, []);
  return (
    <form className="search-field" onSubmit={(e) => { e.preventDefault(); onSubmit(); ref.current?.blur(); }}>
      <Search size={17} className="shrink-0 text-ios-label2" />
      <input ref={ref} type="text" enterKeyHint="go" className="min-w-0 flex-1 bg-transparent outline-none" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label="Cerca o crea" autoComplete="off" />
      {value && <button type="button" className="text-ios-label2" aria-label="Cancella" onClick={() => onChange("")}>✕</button>}
    </form>
  );
}

type Recog = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const getRecognizer = (): Recog | null => { const w = window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog }; const C = w.SpeechRecognition ?? w.webkitSpeechRecognition; return C ? new C() : null; };

/** Microfono: si detta e il testo finisce nel campo. */
function Dictate({ onText }: { onText: (t: string) => void }) {
  const [on, setOn] = useState(false);
  const [ok, setOk] = useState(false);
  const rec = useRef<Recog | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dipende dal telefono
    setOk(!!getRecognizer());
  }, []);
  if (!ok) return null;
  const toggle = () => {
    if (on) return rec.current?.stop();
    const r = getRecognizer();
    if (!r) return;
    r.lang = "it-IT"; r.interimResults = false; r.continuous = true;
    r.onresult = (e) => { const last = e.results[e.results.length - 1]; if (last?.isFinal) onText(last[0].transcript.replace(/\s*\b(punto e virgola|poi)\b\s*/gi, "; ").trim()); };
    r.onend = () => setOn(false); r.onerror = () => setOn(false);
    rec.current = r; r.start(); setOn(true);
  };
  return (
    <button onClick={toggle} className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${on ? "bg-ios-red text-white" : "bg-ios-fill text-tint"}`} aria-label={on ? "Smetti di dettare" : "Detta"}>
      {on && <span className="absolute inset-0 animate-ping rounded-full bg-ios-red/40" aria-hidden />}
      <Mic size={18} className="relative" />
    </button>
  );
}

interface Ctx { profiles: Profile[]; setQ: (v: string) => void; shop: Shopping; update: ReturnType<typeof useHub>["update"]; go: (href: string) => void; done: (msg: string, href?: string) => void }

function buildRows(q: string, p: Quick, state: HubState, { shop, update, go, done, profiles, setQ }: Ctx): R[] {
  const rows: R[] = [];
  const WEB_ICON: Record<string, LucideIcon> = { web: Globe, news: Newspaper, investing: TrendingUp, yahoo: TrendingUp, youtube: PlaySquare };
  const webRows = (text: string) => webTargets(text, state.settings.searchEngine).map((w): R => ({ key: `web-${w.id}`, label: `${w.label}: ${text}`, Icon: WEB_ICON[w.id] ?? Search, web: true, run: () => openExternal(w.url) }));
  const ask = q.match(/^\s*cerca\s+(.+)/i);
  if (ask) return webRows(ask[1].trim());
  const title = p.title || q.trim();
  const today = todayIso();
  const people = p.people.map((x) => x.user_id);
  if (p.mention) {
    const n = norm(p.mention.text);
    const list = profiles.filter((x) => !n || norm(x.name).split(/\s+/).some((w) => w.startsWith(n)));
    for (const x of list.slice(0, 8)) rows.push({ key: `who-${x.user_id}`, label: x.name, hint: "Tagga", Icon: UserPlus, run: () => setQ(q.slice(0, p.mention!.start) + "@" + x.name.split(" ")[0] + " ") });
    if (!list.length) rows.push({ key: "who-none", label: profiles.length ? "Nessuna persona con questo nome" : "Non ci sono ancora altre persone nell'hub", Icon: UserPlus, run: () => {} });
    return rows;
  }
  const create: Record<QuickKind, () => void> = {
    attivita: () => {
      const t = newTask({ title, due: p.date ?? p.endDate, time: p.time, people, ...(p.place ? { location: p.place } : {}) });
      update((s) => ({ ...s, work: { ...s.work, tasks: [t, ...s.work.tasks] } }));
      done(`Attività aggiunta${t.due ? ` per ${fmtDate(t.due)}` : ""}${withWho(p)}`, `/attivita?id=${t.id}`);
    },
    evento: () => {
      const date = p.date ?? today;
      const id = newId();
      update((s) => ({ ...s, notifications: { ...s.notifications, deadlines: [...s.notifications.deadlines, { id, title, kind: "promemoria", amount: null, date, time: p.time, repeat: "no", remindDays: 0, note: "", done: [], people, ...(p.endDate ? { endDate: p.endDate } : {}), ...(p.endTime ? { endTime: p.endTime } : {}), ...(p.place ? { location: p.place } : {}) }] } }));
      done(`Evento aggiunto: ${fmtDate(date)}${p.time ? ` alle ${p.time}` : ""}${withWho(p)}`, `/calendario?evento=${id}&giorno=${date}`);
    },
    nota: () => {
      const id = newId();
      update((s) => ({ ...s, work: { ...s.work, notes: [{ id, title: title || "Nuova nota", icon: "📝", folder: "", tags: [], body: "", date: null, assetId: null, pinned: false, createdAt: Date.now(), updatedAt: Date.now() }, ...s.work.notes] } }));
      done("Nota creata", `/note?id=${id}`);
    },
    compra: () => { void (async () => {
      const listId = shop.lists[0]?.id ?? (await shop.createList("Spesa"));
      if (!listId) return;
      for (const part of title.split(/[,;]/)) if (part.trim()) shop.addItem(listId, part);
      done(`Aggiunto alla lista «${shop.lists[0]?.title ?? "Spesa"}»`, "/spesa");
    })(); },
    ferie: () => addLeave("ferie"),
    permesso: () => addLeave("permesso"),
    spesa: () => addTxn("spesa"),
    entrata: () => addTxn("entrata"),
    risparmio: () => addTxn("risparmio"),
    pagamento: () => {
      const date = p.date ?? p.endDate ?? today;
      const id = newId();
      update((s) => ({ ...s, notifications: { ...s.notifications, deadlines: [...s.notifications.deadlines, { id, title, kind: "pagamento", amount: p.amount, date, time: p.time, repeat: "no", remindDays: 3, note: "", done: [], category: "altro", ...(people.length ? { people } : {}) }] } }));
      done(`Scadenza aggiunta: ${fmtDate(date)}`, `/calendario?evento=${id}&giorno=${date}`);
    },
  };
  function addLeave(type: "ferie" | "permesso") {
    const date = p.date ?? today;
    update((s) => ({ ...s, job: { ...s.job, enabled: true, leaves: true, entries: [...s.job.entries, { id: newId(), type, date, ...(p.endDate && p.endDate > date ? { endDate: p.endDate } : {}), ...(type === "permesso" && p.time && p.endTime ? { start: p.time, end: p.endTime } : {}), note: p.title }] } }));
    done(`${type === "ferie" ? "Ferie" : "Permesso"}: ${fmtDate(date)}${p.endDate ? ` → ${fmtDate(p.endDate)}` : ""}`, "/lavoro");
  }
  function addTxn(kind: TxnKind) {
    if (p.amount == null) return;
    const cats = state.budget.categories.filter((c) => c.kind === kind);
    const n = norm(title);
    const sub = kind === "spesa" ? subOf(state, title) : null;
    const cat = cats.find((c) => c.id === sub?.categoryId) ?? cats.find((c) => n.includes(norm(c.name)) || norm(c.name).split(/\s+/).some((w) => w.length > 3 && n.includes(w))) ?? cats.find((c) => /altr/i.test(c.name)) ?? cats[0];
    if (!cat) return;
    const id = newId();
    update((s) => addTransaction(s, { id, date: p.date ?? today, kind, categoryId: cat.id, amount: p.amount!, name: sub?.name ?? title, note: "" }));
    done(`${recorded(kind)} in «${cat.name}»`, "/budget");
  }
  const verbish = (x: string) => /^(?:\S+(?:are|ere|ire)|pagare|bollo|ritirare)\b/i.test(x.trim()) || !!parseQuick(x).date;
  const split = splitMany(q);
  const many = !p.kind || p.kind === "attivita" ? split : p.kind === "compra" && split && split.parts.slice(1).some(verbish) ? { ...split, strong: true } : null;
  const manyRow = (): R | null => {
    if (!many) return null;
    const items = many.parts.map((x) => { const one = parseQuick(x, profiles); return one.kind && one.kind !== "attivita" ? parseQuick(`attività ${x}`, profiles) : one; });
    const dated = items.filter((x) => x.date).length;
    return { key: "c-many", label: `Crea ${items.length} attività: ${items.map((x) => x.title || "…").join(" · ")}`, hint: dated ? `${dated} con data` : undefined, Icon: ListChecks, create: true, run: () => {
      const tasks = items.filter((x) => x.title).map((x) => newTask({ title: x.title, due: x.date ?? x.endDate, time: x.time, people: x.people.map((y) => y.user_id), ...(x.place ? { location: x.place } : {}) }));
      update((s) => ({ ...s, work: { ...s.work, tasks: [...tasks, ...s.work.tasks] } }));
      done(`${tasks.length} attività aggiunte`, "/attivita");
    } };
  };
  if (many?.strong) {
    rows.push(manyRow()!);
    if (p.kind === "attivita" || p.kind === "compra") {
      if (p.kind === "compra" && title) rows.push({ key: "create", label: `Aggiungi alla lista della spesa: ${title}`, Icon: ShoppingCart, run: create.compra, create: true });
      return rows;
    }
  }
  if (p.kind) {
    const k = KIND[p.kind];
    const needsAmount = (p.kind === "spesa" || p.kind === "entrata" || p.kind === "risparmio") && p.amount == null;
    if ((p.kind === "ferie" || p.kind === "permesso") && (p.date || p.endDate)) {
      rows.push({ key: "create", label: `Segna ${k.label.toLowerCase()}: ${fmtDate(p.date ?? today)}${p.endDate ? ` → ${fmtDate(p.endDate)}` : ""}${p.time && p.endTime ? ` ${p.time}–${p.endTime}` : ""}${p.title ? ` · ${p.title}` : ""}`, Icon: k.Icon, run: create[p.kind], create: true });
      return rows;
    }
    if (p.kind === "ferie" || p.kind === "permesso") { rows.push({ key: "help", label: "Scrivi quando, es. «ferie dal 27 al 30 dicembre»", Icon: k.Icon, run: () => {} }); return rows; }
    if (title && !needsAmount) rows.push({ key: "create", label: p.kind === "compra" ? `Aggiungi alla lista della spesa: ${title}` : `Crea ${k.label.toLowerCase()}: ${title}`, Icon: k.Icon, run: create[p.kind], create: true });
    else rows.push({ key: "help", label: needsAmount ? `Scrivi anche l'importo, es. «${p.kind === "risparmio" ? "risparmio 200 PAC" : p.kind === "entrata" ? "entrata 1500 stipendio" : "spesa 25 benzina"}»` : "Scrivi il testo…", Icon: k.Icon, run: () => {} });
    return rows;
  }
  const term = norm(q.trim());
  if (term) {
    rows.push({ key: "c-task", label: `Crea attività: ${title}`, hint: p.date ? fmtDate(p.date) + (p.time ? ` ${p.time}` : "") : undefined, Icon: SquareCheckBig, run: create.attivita, create: true });
    if (many && !many.strong) rows.push(manyRow()!);
    if (p.date) rows.push({ key: "c-event", label: `Crea evento: ${title}`, Icon: CalendarPlus, run: create.evento, create: true });
  }
  const match = (s: string) => !term || norm(s).includes(term);
  const add = (r: R) => rows.length < 40 && rows.push(r);
  if (match("calcolatrice")) add({ key: "tool-calc", label: "Calcolatrice", Icon: Calculator, run: () => go("/strumenti/calcolatrice") });
  if (match("timer") || match("pomodoro") || match("cronometro")) add({ key: "tool-timer", label: "Timer e pomodoro", Icon: Timer, run: () => go("/strumenti/timer") });
  PAGES.filter(([, l]) => match(l)).slice(0, term ? 5 : 13).forEach(([href, l]) => add({ key: `p${href}${l}`, label: l, Icon: FileText, run: () => go(href) }));
  if (!term) return rows;
  state.work.tasks.filter((t) => match(t.title) || t.tags.some(match)).slice(0, 6).forEach((t) => add({ key: `t${t.id}`, label: t.title, hint: t.status === "fatta" ? "Fatta" : t.due ? fmtDate(t.due) : "Attività", Icon: SquareCheckBig, run: () => go(`/attivita?id=${t.id}`) }));
  state.work.notes.filter((n) => match(n.title) || match(n.body) || n.tags.some(match)).slice(0, 6).forEach((n) => add({ key: `n${n.id}`, label: `${n.icon} ${n.title}`, hint: "Nota", Icon: StickyNote, run: () => go(`/note?id=${n.id}`) }));
  state.pages.list.filter((pg) => match(pg.title)).slice(0, 5).forEach((pg) => add({ key: `pg${pg.id}`, label: `${pg.icon} ${pg.title || "Senza titolo"}`, hint: "Pagina", Icon: FileText, run: () => go(`/pagine?id=${pg.id}`) }));
  state.notifications.deadlines.filter((d) => match(d.title)).slice(0, 5).forEach((d) => add({ key: `d${d.id}`, label: d.title, hint: fmtDate(d.date), Icon: CalendarPlus, run: () => go(d.preset ? "/notifiche" : `/calendario?evento=${d.id}&giorno=${d.date}`) }));
  state.portfolios.assets.filter((a) => match(a.name) || match(a.symbol) || match(a.isin)).slice(0, 5).forEach((a) => add({ key: `a${a.id}`, label: a.name, hint: "Portafoglio", Icon: Wallet, run: () => go(`/portafogli/titolo?id=${a.id}`) }));
  state.markets.watchlist.filter((w) => match(w.label) || match(w.symbol)).slice(0, 5).forEach((w) => add({ key: `w${w.id}`, label: `${w.label} (${w.symbol})`, hint: "Grafico", Icon: TrendingUp, run: () => { update((s) => ({ ...s, markets: { ...s.markets, lastSymbol: w.symbol } })); go(`/borsa/titolo?s=${encodeURIComponent(w.symbol)}`); } }));
  state.news.saved.filter((n) => match(n.title)).slice(0, 4).forEach((n) => add({ key: `s${n.id}`, label: n.title, hint: "Salvata", Icon: Newspaper, run: () => go(`/notizie/leggi?url=${encodeURIComponent(n.link)}`) }));
  state.media.audiobooks.filter((a) => match(a.title) || match(a.author)).slice(0, 3).forEach((a) => add({ key: `b${a.id}`, label: a.title, hint: "Audiolibro", Icon: FileText, run: () => go("/ascolta?tab=audiolibri") }));
  [...state.media.channels, ...state.media.podcasts].filter((c) => match(c.title)).slice(0, 4).forEach((c) => add({ key: `m${c.id}`, label: c.title, hint: "feedUrl" in c ? "Podcast" : "Canale", Icon: PlaySquare, run: () => go("feedUrl" in c ? "/ascolta" : "/video") }));
  add({ key: "note-create", label: `Crea nota: ${title}`, Icon: StickyNote, run: create.nota, create: true });
  rows.push(...webRows(q.trim()));
  return rows;
}
