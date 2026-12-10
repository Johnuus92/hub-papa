"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarPlus, FileText, Search, ShoppingCart, SquareCheckBig, StickyNote, Wallet, type LucideIcon,
} from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { parseAmount } from "@/lib/budget";
import { newTask, parseWhen, todayIso, type ParsedWhen } from "@/lib/work";
import { useProfiles } from "@/lib/people";
import { useShopping, type Shopping } from "@/lib/shopping/useShopping";
import type { Profile } from "@/lib/chat";
import type { HubState } from "@/lib/types";

const EVENT = "hub:launcher";
export const openLauncher = () => window.dispatchEvent(new Event(EVENT));

const PAGES: [string, string][] = [
  ["/", "Oggi"], ["/calendario", "Calendario"], ["/attivita", "Attività"], ["/note", "Note"], ["/notifiche", "Notifiche"],
  ["/borsa", "Borsa e analisi tecnica"], ["/portafogli", "Portafogli"], ["/budget", "Budget familiare"], ["/notizie", "Notizie"],
  ["/video", "Video"], ["/ascolta", "Podcast e audiolibri"], ["/posta", "Posta"], ["/spesa", "Lista della spesa"], ["/spedizioni", "Spedizioni"], ["/giochi", "Giochi del giorno"], ["/chat", "Chat e WhatsApp"], ["/impostazioni", "Impostazioni"],
  ["/impostazioni#scadenze", "Impostazioni › Scadenze automatiche"], ["/impostazioni#riquadri", "Impostazioni › Pagina iniziale"],
  ["/notifiche", "Casa e fisco (scadenze, bollette)"],
];

type Kind = "attivita" | "evento" | "nota" | "spesa" | "entrata" | "pagamento" | "compra";
const PREFIX: [RegExp, Kind][] = [
  [/^(nuova\s+)?(attivit[aà]|task|da\s+fare|fare)\s+/i, "attivita"],
  [/^(nuovo\s+)?(evento|appuntamento|promemoria|ricordami(\s+di)?)\s+/i, "evento"],
  [/^(nuova\s+)?nota\s+/i, "nota"],
  [/^(compra(re)?|lista(\s+(della\s+)?spesa)?|da\s+comprare)\s+/i, "compra"],
  [/^(nuova\s+)?spesa\s+/i, "spesa"],
  [/^(nuova\s+)?entrata\s+/i, "entrata"],
  [/^(nuova\s+)?(scadenza|pagamento|bolletta)\s+/i, "pagamento"],
];
const KIND_LABEL: Record<Kind, { label: string; Icon: LucideIcon }> = {
  attivita: { label: "Attività", Icon: SquareCheckBig },
  evento: { label: "Evento", Icon: CalendarPlus },
  nota: { label: "Nota", Icon: StickyNote },
  spesa: { label: "Spesa", Icon: Wallet },
  entrata: { label: "Entrata", Icon: Wallet },
  pagamento: { label: "Scadenza", Icon: CalendarPlus },
  compra: { label: "Lista della spesa", Icon: ShoppingCart },
};

interface Row {
  key: string;
  label: string;
  hint?: string;
  Icon: LucideIcon;
  run: () => void;
  create?: boolean;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fmtDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });

/** Estrae un importo (25, 25,50, 25€) e lo toglie dal testo. */
function takeAmount(text: string): { amount: number | null; rest: string } {
  const m = /(?:^|\s)(\d+(?:[.,]\d{1,2})?)\s?(?:€|euro)?(?=\s|$)/i.exec(text);
  if (!m) return { amount: null, rest: text };
  return { amount: parseAmount(m[1]), rest: (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim() };
}

/** Barra «Cerca o crea qualsiasi cosa» (Ctrl+K): cerca in tutto l'hub o crea attività, eventi, note e movimenti. */
export default function QuickLauncher() {
  const { state, update } = useHub();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [toast, setToast] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 0);
  }, [open]);

  const close = () => {
    setOpen(false);
    setQ("");
    setSel(0);
  };
  const done = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
    close();
  };

  const { profiles } = useProfiles();
  const shop = useShopping();
  const parsed = useMemo(() => parseCommand(q, profiles), [q, profiles]);
  const rows = useMemo(() => buildRows(q, parsed, state, { shop, update, router, done, close }), [q, parsed, state, update, router, shop]); // eslint-disable-line react-hooks/exhaustive-deps -- done/close sono stabili nell'uso
  const active = Math.min(sel, Math.max(rows.length - 1, 0));

  if (!open) return toast ? <Toast text={toast} /> : null;

  return (
    <>
      <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 px-4 pt-[12vh]" onMouseDown={close}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cerca o crea"
          className="w-full max-w-2xl overflow-hidden rounded-2xl border border-frame-line bg-frame text-frame-fg shadow-2xl"
          style={{ color: "var(--frame-fg)" }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3 border-b border-frame-line px-4 py-3">
            <Search size={18} className="text-frame-muted" />
            <input
              ref={input}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSel(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") close();
                else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSel((s) => Math.min(s + 1, rows.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSel((s) => Math.max(s - 1, 0));
                } else if (e.key === "Enter") rows[active]?.run();
              }}
              placeholder="Cerca, oppure scrivi «attività domani 10:00 chiamare il notaio»"
              className="min-w-0 flex-1 bg-transparent text-[1.05em] outline-none placeholder:text-frame-muted"
              aria-label="Cerca o crea"
            />
            {parsed.kind && <span className="rounded-full bg-accent px-2.5 py-0.5 text-[0.8em] font-semibold text-white">{KIND_LABEL[parsed.kind].label}</span>}
            <kbd className="rounded-md bg-frame-hover px-1.5 py-0.5 text-[0.75em] text-frame-muted">esc</kbd>
          </div>
          {(parsed.when.date || parsed.when.time || parsed.amount != null || parsed.people.length > 0) && (
            <div className="flex flex-wrap gap-2 border-b border-frame-line px-4 py-2 text-[0.85em]">
              {parsed.when.date && <span className="rounded-md bg-accent/25 px-2 py-0.5">📅 {fmtDate(parsed.when.date)}</span>}
              {parsed.when.time && <span className="rounded-md bg-accent/25 px-2 py-0.5">🕒 {parsed.when.time}</span>}
              {parsed.people.map((x) => <span key={x.user_id} className="rounded-md bg-accent/25 px-2 py-0.5">👤 {x.name}</span>)}
              {parsed.amount != null && <span className="rounded-md bg-accent/25 px-2 py-0.5">💶 {parsed.amount.toLocaleString("it-IT", { style: "currency", currency: "EUR" })}</span>}
            </div>
          )}
          <ul className="max-h-[50vh] overflow-y-auto py-2" role="listbox">
            {rows.length === 0 && <li className="px-4 py-3 text-frame-muted">Nessun risultato</li>}
            {rows.map((r, i) => (
              <li key={r.key} role="option" aria-selected={i === active}>
                <button
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left ${i === active ? "bg-frame-hover" : ""}`}
                  onMouseEnter={() => setSel(i)}
                  onClick={r.run}
                >
                  <r.Icon size={17} className={r.create ? "text-accent" : "text-frame-muted"} />
                  <span className="min-w-0 flex-1 truncate">{r.label}</span>
                  {r.hint && <span className="shrink-0 text-[0.8em] text-frame-muted">{r.hint}</span>}
                  {i === active && <span className="text-frame-muted">↵</span>}
                </button>
              </li>
            ))}
          </ul>
          <div className="border-t border-frame-line px-4 py-2 text-[0.78em] text-frame-muted">
            Scrivi <b>attività</b>, <b>evento</b>, <b>nota</b>, <b>compra</b> (lista della spesa), <b>spesa</b>, <b>entrata</b> o <b>scadenza</b> seguito dal testo. Date: oggi, domani, venerdì, 12/1 · ore: 10:00 · <b>@nome</b> per invitare qualcuno
          </div>
        </div>
      </div>
      {toast && <Toast text={toast} />}
    </>
  );
}

function Toast({ text }: { text: string }) {
  return (
    <div role="status" className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-frame px-5 py-2.5 text-frame-fg shadow-2xl" style={{ color: "var(--frame-fg)" }}>
      ✓ {text}
    </div>
  );
}

interface Parsed {
  kind: Kind | null;
  body: string;
  when: ParsedWhen;
  amount: number | null;
  people: Profile[];
}

/** «@nome» tagga un utente dell'hub (basta l'inizio del nome). */
function takePeople(text: string, profiles: Profile[]): { people: Profile[]; rest: string } {
  const people: Profile[] = [];
  const rest = text.replace(/@([\p{L}'-]+)/gu, (m, n: string) => {
    const p = profiles.find((x) => norm(x.name).split(/\s+/).some((w) => w.startsWith(norm(n))));
    if (!p) return m;
    if (!people.includes(p)) people.push(p);
    return "";
  });
  return { people, rest: rest.replace(/\s+/g, " ").trim() };
}

function parseCommand(q: string, profiles: Profile[] = []): Parsed {
  let kind: Kind | null = null;
  const tagged = takePeople(q.trim(), profiles);
  let body = tagged.rest;
  for (const [re, k] of PREFIX) {
    if (re.test(body)) {
      kind = k;
      body = body.replace(re, "");
      break;
    }
  }
  let amount: number | null = null;
  if (kind === "spesa" || kind === "entrata" || kind === "pagamento") {
    const a = takeAmount(body);
    amount = a.amount;
    body = a.rest;
  }
  const when = kind === "nota" || kind === "compra" ? { date: null, time: "", rest: body } : parseWhen(body);
  return { kind, body: when.rest, when, amount, people: tagged.people };
}

const withWho = (p: Parsed) => (p.people.length ? `, con ${p.people.map((x) => x.name.split(" ")[0]).join(", ")}` : "");

interface Ctx {
  shop: Shopping;
  update: ReturnType<typeof useHub>["update"];
  router: ReturnType<typeof useRouter>;
  done: (msg: string) => void;
  close: () => void;
}

function buildRows(q: string, p: Parsed, state: HubState, { shop, update, router, done, close }: Ctx): Row[] {
  const rows: Row[] = [];
  const go = (href: string) => () => {
    close();
    router.push(href);
  };
  const title = p.body || q.trim();
  const today = todayIso();

  const create: Record<Kind, () => void> = {
    attivita: () => {
      update((s) => ({ ...s, work: { ...s.work, tasks: [newTask({ title, due: p.when.date, time: p.when.time, people: p.people.map((x) => x.user_id) }), ...s.work.tasks] } }));
      done(`Attività aggiunta${p.when.date ? ` per ${fmtDate(p.when.date)}` : ""}${withWho(p)}`);
    },
    evento: () => {
      const date = p.when.date ?? today;
      update((s) => ({
        ...s,
        notifications: {
          ...s.notifications,
          deadlines: [...s.notifications.deadlines, { id: newId(), title, kind: "promemoria", amount: null, date, time: p.when.time, repeat: "no", remindDays: 0, note: "", done: [], people: p.people.map((x) => x.user_id) }],
        },
      }));
      done(`Evento aggiunto al calendario: ${fmtDate(date)}${p.when.time ? ` alle ${p.when.time}` : ""}${withWho(p)}`);
    },
    nota: () => {
      const id = newId();
      update((s) => ({
        ...s,
        work: {
          ...s.work,
          notes: [{ id, title: title || "Nuova nota", icon: "📝", folder: "", tags: [], body: "", date: null, assetId: null, pinned: false, createdAt: Date.now(), updatedAt: Date.now() }, ...s.work.notes],
        },
      }));
      close();
      router.push(`/note?id=${id}`);
    },
    compra: () => {
      void (async () => {
        const listId = shop.lists[0]?.id ?? (await shop.createList("Spesa"));
        if (!listId) return;
        for (const part of title.split(/[,;]/)) if (part.trim()) shop.addItem(listId, part);
        done(`Aggiunto alla lista «${shop.lists[0]?.title ?? "Spesa"}»`);
      })();
    },
    spesa: () => addTxn("spesa"),
    entrata: () => addTxn("entrata"),
    pagamento: () => {
      const date = p.when.date ?? today;
      update((s) => ({
        ...s,
        notifications: {
          ...s.notifications,
          deadlines: [...s.notifications.deadlines, { id: newId(), title, kind: "pagamento", amount: p.amount, date, time: p.when.time, repeat: "no", remindDays: 3, note: "", done: [], category: "altro" }],
        },
      }));
      done(`Scadenza aggiunta: ${fmtDate(date)}`);
    },
  };
  function addTxn(kind: "spesa" | "entrata") {
    if (p.amount == null) return;
    const cats = state.budget.categories.filter((c) => c.kind === kind);
    const n = norm(title);
    const cat = cats.find((c) => n.includes(norm(c.name)) || norm(c.name).split(/\s+/).some((w) => w.length > 3 && n.includes(w))) ?? cats.find((c) => /altr/i.test(c.name)) ?? cats[0];
    if (!cat) return;
    update((s) => ({
      ...s,
      budget: { ...s.budget, transactions: [...s.budget.transactions, { id: newId(), date: p.when.date ?? today, kind, categoryId: cat.id, amount: p.amount!, note: title }] },
    }));
    done(`${kind === "spesa" ? "Spesa" : "Entrata"} registrata in «${cat.name}»`);
  }

  if (p.kind) {
    const k = KIND_LABEL[p.kind];
    const needsAmount = (p.kind === "spesa" || p.kind === "entrata") && p.amount == null;
    if (title && !needsAmount) rows.push({ key: "create", label: p.kind === "compra" ? `Aggiungi alla lista della spesa: ${title}` : `Crea ${k.label.toLowerCase()}: ${title}`, hint: "Invio", Icon: k.Icon, run: create[p.kind], create: true });
    else rows.push({ key: "help", label: needsAmount ? "Scrivi anche l'importo, es. «spesa 25 benzina»" : "Scrivi il testo…", Icon: k.Icon, run: () => {} });
    return rows;
  }

  const term = norm(q.trim());
  if (term) {
    rows.push({ key: "c-task", label: `Crea attività: ${title}`, hint: p.when.date ? fmtDate(p.when.date) + (p.when.time ? ` ${p.when.time}` : "") : undefined, Icon: SquareCheckBig, run: create.attivita, create: true });
    if (p.when.date) rows.push({ key: "c-event", label: `Crea evento: ${title}`, Icon: CalendarPlus, run: create.evento, create: true });
  }
  const match = (s: string) => !term || norm(s).includes(term);
  const add = (r: Row) => rows.length < 40 && rows.push(r);

  PAGES.filter(([, l]) => match(l)).slice(0, term ? 5 : 13).forEach(([href, l]) => add({ key: `p${href}${l}`, label: l, hint: "Vai", Icon: FileText, run: go(href) }));
  if (!term) return rows;
  state.work.tasks.filter((t) => match(t.title) || t.tags.some(match)).slice(0, 6).forEach((t) =>
    add({ key: `t${t.id}`, label: t.title, hint: t.status === "fatta" ? "Attività fatta" : t.due ? `Attività · ${fmtDate(t.due)}` : "Attività", Icon: SquareCheckBig, run: go(`/attivita?id=${t.id}`) }),
  );
  state.work.notes.filter((n) => match(n.title) || match(n.body) || n.tags.some(match)).slice(0, 6).forEach((n) =>
    add({ key: `n${n.id}`, label: `${n.icon} ${n.title}`, hint: "Nota", Icon: StickyNote, run: go(`/note?id=${n.id}`) }),
  );
  state.notifications.deadlines.filter((d) => match(d.title)).slice(0, 5).forEach((d) =>
    add({ key: `d${d.id}`, label: d.title, hint: `Scadenza · ${fmtDate(d.date)}`, Icon: CalendarPlus, run: go(d.preset ? "/notifiche" : "/notifiche") }),
  );
  state.portfolios.assets.filter((a) => match(a.name) || match(a.symbol) || match(a.isin)).slice(0, 5).forEach((a) =>
    add({ key: `a${a.id}`, label: a.name, hint: "Portafoglio", Icon: Wallet, run: go("/portafogli") }),
  );
  state.markets.watchlist.filter((w) => match(w.label) || match(w.symbol)).slice(0, 5).forEach((w) =>
    add({ key: `w${w.id}`, label: `${w.label} (${w.symbol})`, hint: "Grafico", Icon: FileText, run: () => {
      update((s) => ({ ...s, markets: { ...s.markets, lastSymbol: w.symbol } }));
      go("/borsa")();
    } }),
  );
  state.news.saved.filter((n) => match(n.title)).slice(0, 4).forEach((n) =>
    add({ key: `s${n.id}`, label: n.title, hint: "Notizia salvata", Icon: FileText, run: go(`/notizie/leggi?url=${encodeURIComponent(n.link)}`) }),
  );
  state.media.audiobooks.filter((a) => match(a.title) || match(a.author)).slice(0, 3).forEach((a) =>
    add({ key: `b${a.id}`, label: a.title, hint: "Audiolibro", Icon: FileText, run: go("/ascolta") }),
  );
  [...state.media.channels, ...state.media.podcasts].filter((c) => match(c.title)).slice(0, 4).forEach((c) =>
    add({ key: `m${c.id}`, label: c.title, hint: "feedUrl" in c ? "Podcast" : "Canale", Icon: FileText, run: go("feedUrl" in c ? "/ascolta" : "/video") }),
  );
  if (term) add({ key: "note-create", label: `Crea nota: ${title}`, Icon: StickyNote, run: create.nota, create: true });
  return rows;
}
