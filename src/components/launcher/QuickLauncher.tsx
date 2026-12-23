"use client";

import { addTransaction, subOf } from "@/lib/payments";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, CalendarDays, ListChecks, Mic, CalendarPlus, Clock, Euro, FileText, Flame, Globe, type LucideIcon, MapPin, Newspaper, PiggyBank, PlaySquare, Search, ShoppingCart, SquareCheckBig, StickyNote, Timer, TrendingUp, User, UserPlus, Wallet } from "lucide-react";
import { toggleCalculator } from "@/components/calc/CalcOverlay";
import { toggleTimer } from "@/components/timer/TimerOverlay";
import { parseQuick, splitMany, type Quick, type QuickKind, type SegType } from "@/lib/quick";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { newTask, todayIso } from "@/lib/work";
import { webTargets } from "@/lib/websearch";
import { useProfiles } from "@/lib/people";
import { useShopping, type Shopping } from "@/lib/shopping/useShopping";
import type { Profile } from "@/lib/chat";
import { recorded } from "@/lib/budget";
import type { HubState, TxnKind } from "@/lib/types";

const EVENT = "hub:launcher";
export const openLauncher = () => window.dispatchEvent(new Event(EVENT));

const PAGES: [string, string][] = [
  ["/", "Oggi"], ["/calendario", "Calendario"], ["/attivita", "Attività"], ["/andamento", "Andamento: com'è andata la settimana"], ["/note", "Note"], ["/notifiche", "Notifiche"],
  ["/borsa", "Borsa e analisi tecnica"], ["/portafogli", "Portafogli"], ["/budget", "Budget familiare"], ["/notizie", "Notizie"],
  ["/video", "Video"], ["/ascolta", "Audio: podcast, audiolibri e Spotify"], ["/posta", "Posta"], ["/spesa", "Lista della spesa"], ["/spedizioni", "Spedizioni"], ["/salute", "Salute: passi, sonno, cuore"], ["/sport", "Sport: partite e dove vederle"], ["/giochi", "Giochi del giorno"], ["/giochi/scacchi", "Scacchi"], ["/chat", "Chat e WhatsApp"], ["/impostazioni", "Impostazioni"],
  ["/impostazioni#scadenze", "Impostazioni › Scadenze automatiche"], ["/impostazioni#riquadri", "Impostazioni › Pagina iniziale"],
  ["/notifiche", "Casa e fisco (scadenze, bollette)"], ["/lavoro", "Ferie e permessi"], ["/pagine", "Pagine personali"],
  ["/impostazioni#lavoro", "Impostazioni › Lavoro e orario"], ["/impostazioni#menu", "Impostazioni › Menu e sezioni"], ["/impostazioni#spotify", "Impostazioni › Spotify"],
];

type Kind = QuickKind;
const KIND_LABEL: Record<Kind, { label: string; Icon: LucideIcon }> = {
  attivita: { label: "Attività", Icon: SquareCheckBig },
  evento: { label: "Evento", Icon: CalendarPlus },
  nota: { label: "Nota", Icon: StickyNote },
  spesa: { label: "Spesa", Icon: Wallet },
  entrata: { label: "Entrata", Icon: Wallet },
  risparmio: { label: "Risparmio", Icon: PiggyBank },
  pagamento: { label: "Scadenza", Icon: CalendarPlus },
  compra: { label: "Lista della spesa", Icon: ShoppingCart },
  ferie: { label: "Ferie", Icon: CalendarPlus },
  permesso: { label: "Permesso", Icon: CalendarPlus },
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

/** Barra «Cerca o crea qualsiasi cosa» (Ctrl+K): cerca in tutto l'hub o crea attività, eventi, note e movimenti. */
export default function QuickLauncher() {
  const { state, update } = useHub();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [toast, setToast] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);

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
  const parsed = useMemo(() => parseQuick(q, profiles), [q, profiles]);
  const rows = useMemo(() => buildRows(q, parsed, state, { shop, update, router, done, close, profiles, setQ: (v: string) => { setQ(v); setSel(0); } }), [q, parsed, state, update, router, shop, profiles]); // eslint-disable-line react-hooks/exhaustive-deps -- done/close sono stabili nell'uso
  const active = Math.min(sel, Math.max(rows.length - 1, 0));

  if (!open) return toast ? <Toast text={toast} /> : null;

  return (
    <>
      <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 px-4 pt-[12vh]" onMouseDown={close}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cerca o crea"
          className="hub-pop w-full max-w-2xl overflow-hidden rounded-2xl border border-frame-line bg-frame text-frame-fg shadow-2xl"
          style={{ color: "var(--frame-fg)" }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3 border-b border-frame-line px-4 py-3">
            <Search size={18} className="shrink-0 text-frame-muted" />
            <div className="relative min-w-0 flex-1 text-[1.05em]">
              {/* testo evidenziato dietro al campo: parole chiave, date, orari, luoghi e persone colorati */}
              <div ref={mirror} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre">
                <Highlighted text={q} segs={parsed.segs} />
              </div>
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onPaste={(e) => {
                  const text = e.clipboardData.getData("text");
                  if (!/\n/.test(text.trim())) return;
                  // elenco incollato: una riga = una cosa da fare
                  e.preventDefault();
                  const lines = text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•–]|\d+[.)]|\[[ x]\])\s*/i, "").trim()).filter(Boolean);
                  setQ((v) => (v.trim() ? v.trim() + "; " : "") + lines.join("; "));
                  setSel(0);
                }}
                onScroll={(e) => mirror.current && (mirror.current.scrollLeft = e.currentTarget.scrollLeft)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                  else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSel((s) => Math.min(s + 1, rows.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSel((s) => Math.max(s - 1, 0));
                  } else if (e.key === "Enter") rows[active]?.run();
                  else if (e.key === "Tab" && parsed.mention && rows[0]?.key.startsWith("who-")) {
                    e.preventDefault();
                    rows[0].run();
                  }
                }}
                onKeyUp={(e) => mirror.current && (mirror.current.scrollLeft = e.currentTarget.scrollLeft)}
                placeholder="Cerca, oppure «evento cena venerdì dalle 20 alle 23 in via Roma 5 @Anna»"
                className="relative w-full bg-transparent text-transparent caret-[var(--frame-fg)] outline-none placeholder:text-frame-muted"
                style={{ caretColor: "var(--frame-fg)" }}
                aria-label="Cerca o crea"
                spellCheck={false}
                autoComplete="off"
                autoFocus
              />
            </div>
            <Dictate onText={(t) => { setQ((v) => (v.trim() ? v.trim() + " " : "") + t); setSel(0); input.current?.focus(); }} />
            {parsed.kind && <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[0.8em] font-semibold text-white">{KIND_LABEL[parsed.kind].label}</span>}
            <kbd className="rounded-md bg-frame-hover px-1.5 py-0.5 text-[0.75em] text-frame-muted">esc</kbd>
          </div>
          {(parsed.kind || parsed.date || parsed.time || parsed.amount != null || parsed.people.length > 0 || parsed.place) && (
            <div className="flex flex-wrap items-center gap-2 border-b border-frame-line px-4 py-2 text-[0.85em]">
              {parsed.title && <span className="mr-1 min-w-0 truncate font-semibold">«{parsed.title}»</span>}
              {parsed.date && <Chip type="data"><CalendarDays size={13} className="mr-1 inline align-[-2px]" />{fmtDate(parsed.date)}{parsed.endDate ? ` → ${fmtDate(parsed.endDate)}` : ""}</Chip>}
              {!parsed.date && parsed.endDate && <Chip type="fine">fino a {fmtDate(parsed.endDate)}</Chip>}
              {parsed.time && <Chip type="ora"><Clock size={13} className="mr-1 inline align-[-2px]" />{parsed.time}{parsed.endTime ? `–${parsed.endTime}` : ""}</Chip>}
              {!parsed.time && parsed.endTime && <Chip type="fine">fino alle {parsed.endTime}</Chip>}
              {parsed.place && <Chip type="luogo"><MapPin size={13} className="mr-1 inline align-[-2px]" />{parsed.place}</Chip>}
              {parsed.people.map((x) => <Chip key={x.user_id} type="persona"><User size={13} className="mr-1 inline align-[-2px]" />{x.name}</Chip>)}
              {parsed.amount != null && <Chip type="importo"><Euro size={13} className="mr-1 inline align-[-2px]" />{parsed.amount.toLocaleString("it-IT", { style: "currency", currency: "EUR" })}</Chip>}
            </div>
          )}
          <ul className="max-h-[50vh] overflow-y-auto py-2" role="listbox">
            {rows.length === 0 && <li className="px-4 py-3 text-frame-muted">Nessun risultato</li>}
            {rows.map((r, i) => (
              <li key={r.key} role="option" aria-selected={i === active}>
                <button
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left ${i === active ? "bg-frame-hover" : ""}`}
                  onMouseEnter={() => setSel(i)}
                  onMouseDown={(e) => e.preventDefault() /* il campo resta attivo */}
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
            Inizia con <Mark type="comando">attività</Mark> <Mark type="comando">evento</Mark> <Mark type="comando">nota</Mark> <Mark type="comando">compra</Mark> <Mark type="comando">spesa</Mark> <Mark type="comando">entrata</Mark> <Mark type="comando">risparmio</Mark> <Mark type="comando">scadenza</Mark> <Mark type="comando">cerca</Mark> (sul web), poi il testo.
            Quando: <Mark type="data">domani</Mark> <Mark type="data">venerdì</Mark> <Mark type="data">12/1</Mark> <Mark type="fine">fino al 15</Mark> · ore: <Mark type="ora">alle 10</Mark> <Mark type="ora">dalle 20 alle 23</Mark> · dove: <Mark type="luogo">in via Roma 5</Mark> <Mark type="luogo">presso…</Mark> · chi: <Mark type="persona">@nome</Mark>
          </div>
        </div>
      </div>
      {toast && <Toast text={toast} />}
    </>
  );
}

/* riconoscimento vocale del browser (gratis in Chrome, Edge e Safari) */
type Recog = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
function getRecognizer(): Recog | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

/** Microfono: si detta e il testo finisce nella barra. «Punto e virgola» o «poi» separano più cose da fare. */
function Dictate({ onText }: { onText: (t: string) => void }) {
  const [on, setOn] = useState(false);
  const rec = useRef<Recog | null>(null);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dipende dal browser
    setOk(!!getRecognizer());
  }, []);
  if (!ok) return null;
  const toggle = () => {
    if (on) return rec.current?.stop();
    const r = getRecognizer();
    if (!r) return;
    r.lang = "it-IT";
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      if (last?.isFinal) onText(last[0].transcript.replace(/\s*\b(punto e virgola|poi)\b\s*/gi, "; ").trim());
    };
    r.onend = () => setOn(false);
    r.onerror = () => setOn(false);
    rec.current = r;
    r.start();
    setOn(true);
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${on ? "bg-accent text-white" : "text-frame-muted hover:bg-frame-hover hover:text-frame-fg"}`}
      aria-label={on ? "Smetti di dettare" : "Detta (più cose da fare: separale con «poi»)"}
      title={on ? "Sto ascoltando… clic per fermare" : "Detta · per più attività di' «poi» tra una e l'altra"}
    >
      {on && <span className="absolute inset-0 animate-ping rounded-full bg-accent/40" aria-hidden />}
      <Mic size={16} className="relative" />
    </button>
  );
}

const SEG_STYLE: Record<SegType, string> = {
  comando: "bg-accent/35 text-frame-fg font-semibold",
  data: "bg-sky-500/30 text-frame-fg",
  ora: "bg-sky-500/30 text-frame-fg",
  fine: "bg-indigo-500/35 text-frame-fg",
  persona: "bg-pink-500/35 text-frame-fg",
  luogo: "bg-emerald-500/30 text-frame-fg",
  importo: "bg-amber-500/35 text-frame-fg",
};

/** Il testo scritto, con i pezzi riconosciuti evidenziati (stessa larghezza del campo: niente padding). */
function Highlighted({ text, segs }: { text: string; segs: Quick["segs"] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const g of segs) {
    if (g.start < at) continue;
    if (g.start > at) out.push(<span key={`t${at}`} style={{ color: "var(--frame-fg)" }}>{text.slice(at, g.start)}</span>);
    out.push(<mark key={`s${g.start}`} className={`rounded ${SEG_STYLE[g.type]}`} style={{ color: "var(--frame-fg)", boxShadow: "0 0 0 2px transparent" }}>{text.slice(g.start, g.end)}</mark>);
    at = g.end;
  }
  if (at < text.length) out.push(<span key={`t${at}`} style={{ color: "var(--frame-fg)" }}>{text.slice(at)}</span>);
  return <>{out}</>;
}

function Mark({ type, children }: { type: SegType; children: React.ReactNode }) {
  return <mark className={`rounded px-1 ${SEG_STYLE[type]}`} style={{ color: "var(--frame-fg)" }}>{children}</mark>;
}
function Chip({ type, children }: { type: SegType; children: React.ReactNode }) {
  return <span className={`rounded-md px-2 py-0.5 ${SEG_STYLE[type]}`} style={{ color: "var(--frame-fg)" }}>{children}</span>;
}

function Toast({ text }: { text: string }) {
  return (
    <div role="status" className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-frame px-5 py-2.5 text-frame-fg shadow-2xl" style={{ color: "var(--frame-fg)" }}>
      ✓ {text}
    </div>
  );
}

type Parsed = Quick;

const withWho = (p: Parsed) => (p.people.length ? `, con ${p.people.map((x) => x.name.split(" ")[0]).join(", ")}` : "");

interface Ctx {
  profiles: Profile[];
  setQ: (v: string) => void;
  shop: Shopping;
  update: ReturnType<typeof useHub>["update"];
  router: ReturnType<typeof useRouter>;
  done: (msg: string) => void;
  close: () => void;
}

function buildRows(q: string, p: Parsed, state: HubState, { shop, update, router, done, close, profiles, setQ }: Ctx): Row[] {
  const rows: Row[] = [];
  const WEB_ICON: Record<string, LucideIcon> = { web: Globe, news: Newspaper, investing: TrendingUp, yahoo: TrendingUp, youtube: PlaySquare };
  const webRows = (text: string) =>
    webTargets(text, state.settings.searchEngine).map((w): Row => ({ key: `web-${w.id}`, label: `${w.label}: ${text}`, hint: "Nuova scheda", Icon: WEB_ICON[w.id] ?? Search, run: () => (close(), void window.open(w.url, "_blank", "noopener")) }));
  // «cerca …» = ricerca sul web: prima riga Google (Invio), poi gli altri siti
  const ask = q.match(/^\s*cerca\s+(.+)/i);
  if (ask) return webRows(ask[1].trim());
  const go = (href: string) => () => {
    close();
    router.push(href);
  };
  const title = p.title || q.trim();
  const today = todayIso();
  const people = p.people.map((x) => x.user_id);
  /** Dopo la creazione si apre il dettaglio, per completare (note, luogo, persone…). */
  const open = (msg: string, href: string) => {
    done(msg);
    router.push(href);
  };

  // «@…» in scrittura: si propongono le persone taggabili
  if (p.mention) {
    const n = norm(p.mention.text);
    const list = profiles.filter((x) => !n || norm(x.name).split(/\s+/).some((w) => w.startsWith(n)));
    for (const x of list.slice(0, 8))
      rows.push({
        key: `who-${x.user_id}`,
        label: x.name,
        hint: "Tagga",
        Icon: UserPlus,
        run: () => setQ(q.slice(0, p.mention!.start) + "@" + x.name.split(" ")[0] + " "),
      });
    if (!list.length) rows.push({ key: "who-none", label: profiles.length ? "Nessuna persona con questo nome" : "Non ci sono ancora altre persone nell'hub", Icon: UserPlus, run: () => {} });
  }

  const create: Record<Kind, () => void> = {
    attivita: () => {
      const t = newTask({ title, due: p.date ?? p.endDate, time: p.time, people, note: p.place ? `📍 ${p.place}` : "" });
      update((s) => ({ ...s, work: { ...s.work, tasks: [t, ...s.work.tasks] } }));
      open(`Attività aggiunta${t.due ? ` per ${fmtDate(t.due)}` : ""}${withWho(p)}`, `/attivita?id=${t.id}`);
    },
    evento: () => {
      const date = p.date ?? today;
      const id = newId();
      update((s) => ({
        ...s,
        notifications: {
          ...s.notifications,
          deadlines: [
            ...s.notifications.deadlines,
            {
              id, title, kind: "promemoria", amount: null, date, time: p.time, repeat: "no", remindDays: 0, note: "", done: [], people,
              ...(p.endDate ? { endDate: p.endDate } : {}),
              ...(p.endTime ? { endTime: p.endTime } : {}),
              ...(p.place ? { location: p.place } : {}),
            },
          ],
        },
      }));
      open(`Evento aggiunto: ${fmtDate(date)}${p.time ? ` alle ${p.time}` : ""}${withWho(p)}`, `/calendario?evento=${id}&giorno=${date}`);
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
        open(`Aggiunto alla lista «${shop.lists[0]?.title ?? "Spesa"}»`, "/spesa");
      })();
    },
    ferie: () => addLeave("ferie"),
    permesso: () => addLeave("permesso"),
    spesa: () => addTxn("spesa"),
    entrata: () => addTxn("entrata"),
    risparmio: () => addTxn("risparmio"),
    pagamento: () => {
      const date = p.date ?? p.endDate ?? today;
      const id = newId();
      update((s) => ({
        ...s,
        notifications: {
          ...s.notifications,
          deadlines: [...s.notifications.deadlines, { id, title, kind: "pagamento", amount: p.amount, date, time: p.time, repeat: "no", remindDays: 3, note: "", done: [], category: "altro", ...(people.length ? { people } : {}) }],
        },
      }));
      open(`Scadenza aggiunta: ${fmtDate(date)}`, `/calendario?evento=${id}&giorno=${date}`);
    },
  };
  function addLeave(type: "ferie" | "permesso") {
    const date = p.date ?? today;
    update((s) => ({
      ...s,
      job: {
        ...s.job,
        enabled: true,
        leaves: true,
        entries: [...s.job.entries, { id: newId(), type, date, ...(p.endDate && p.endDate > date ? { endDate: p.endDate } : {}), ...(type === "permesso" && p.time && p.endTime ? { start: p.time, end: p.endTime } : {}), note: p.title }],
      },
    }));
    open(`${type === "ferie" ? "Ferie" : "Permesso"}: ${fmtDate(date)}${p.endDate ? ` → ${fmtDate(p.endDate)}` : ""}`, "/lavoro");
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
    open(`${recorded(kind)} in «${cat.name}»`, "/budget");
  }

  if (p.mention) return rows;

  // più cose da fare in un colpo (separate da «;», a capo o virgole)
  // «comprare il pane, chiamare il commercialista venerdì…»: se dopo il primo pezzo ci sono verbi o date è un elenco di cose da fare, non la spesa
  const verbish = (x: string) => /^(?:\S+(?:are|ere|ire)|pagare|bollo|ritirare)\b/i.test(x.trim()) || !!parseQuick(x).date;
  const split = splitMany(q);
  const many = !p.kind || p.kind === "attivita" ? split : p.kind === "compra" && split && split.parts.slice(1).some(verbish) ? { ...split, strong: true } : null;
  const manyRow = (): Row | null => {
    if (!many) return null;
    // ogni pezzo è un'attività: «comprare il pane» resta tale (non diventa la lista della spesa)
    const items = many.parts.map((x) => {
      const one = parseQuick(x, profiles);
      return one.kind && one.kind !== "attivita" ? parseQuick(`attività ${x}`, profiles) : one;
    });
    const dated = items.filter((x) => x.date).length;
    return {
      key: "c-many",
      label: `Crea ${items.length} attività: ${items.map((x) => x.title || "…").join(" · ")}`,
      hint: dated ? `${dated} con data` : undefined,
      Icon: ListChecks,
      create: true,
      run: () => {
        const tasks = items.filter((x) => x.title).map((x) => newTask({ title: x.title, due: x.date ?? x.endDate, time: x.time, people: x.people.map((y) => y.user_id), ...(x.place ? { location: x.place } : {}) }));
        update((s) => ({ ...s, work: { ...s.work, tasks: [...tasks, ...s.work.tasks] } }));
        done(`${tasks.length} attività aggiunte`);
        router.push("/attivita");
      },
    };
  };
  if (many?.strong) {
    rows.push(manyRow()!);
    if (p.kind === "attivita" || p.kind === "compra") {
      // la lista della spesa resta come seconda scelta
      if (p.kind === "compra" && title) rows.push({ key: "create", label: `Aggiungi alla lista della spesa: ${title}`, Icon: ShoppingCart, run: create.compra, create: true });
      return rows;
    }
  }
  if (p.kind) {
    const k = KIND_LABEL[p.kind];
    const needsAmount = (p.kind === "spesa" || p.kind === "entrata" || p.kind === "risparmio") && p.amount == null;
    if ((p.kind === "ferie" || p.kind === "permesso") && (p.date || p.endDate)) {
      rows.push({ key: "create", label: `Segna ${k.label.toLowerCase()}: ${fmtDate(p.date ?? today)}${p.endDate ? ` → ${fmtDate(p.endDate)}` : ""}${p.time && p.endTime ? ` ${p.time}–${p.endTime}` : ""}${p.title ? ` · ${p.title}` : ""}`, hint: "Invio", Icon: k.Icon, run: create[p.kind], create: true });
      return rows;
    }
    if (p.kind === "ferie" || p.kind === "permesso") {
      rows.push({ key: "help", label: "Scrivi quando, es. «ferie dal 27 al 30 dicembre» o «permesso venerdì dalle 14 alle 16»", Icon: k.Icon, run: () => {} });
      return rows;
    }
    if (title && !needsAmount) rows.push({ key: "create", label: p.kind === "compra" ? `Aggiungi alla lista della spesa: ${title}` : `Crea ${k.label.toLowerCase()}: ${title}`, hint: "Invio", Icon: k.Icon, run: create[p.kind], create: true });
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
  const add = (r: Row) => rows.length < 40 && rows.push(r);

  if (match("calcolatrice")) add({ key: "tool-calc", label: "Calcolatrice", hint: "Apri", Icon: Calculator, run: () => (close(), toggleCalculator()) });
  if (match("timer") || match("pomodoro") || match("cronometro")) add({ key: "tool-timer", label: "Timer e pomodoro", hint: "Apri", Icon: Timer, run: () => (close(), toggleTimer()) });
  PAGES.filter(([, l]) => match(l)).slice(0, term ? 5 : 13).forEach(([href, l]) => add({ key: `p${href}${l}`, label: l, hint: "Vai", Icon: FileText, run: go(href) }));
  if (!term) return rows;
  state.work.tasks.filter((t) => match(t.title) || t.tags.some(match)).slice(0, 6).forEach((t) =>
    add(t.habit
      ? { key: `t${t.id}`, label: t.title, hint: "Abitudine", Icon: Flame, run: go("/abitudini") }
      : { key: `t${t.id}`, label: t.title, hint: t.status === "fatta" ? "Attività fatta" : t.due ? `Attività · ${fmtDate(t.due)}` : "Attività", Icon: SquareCheckBig, run: go(`/attivita?id=${t.id}`) }),
  );
  state.work.notes.filter((n) => match(n.title) || match(n.body) || n.tags.some(match)).slice(0, 6).forEach((n) =>
    add({ key: `n${n.id}`, label: `${n.icon} ${n.title}`, hint: "Nota", Icon: StickyNote, run: go(`/note?id=${n.id}`) }),
  );
  state.pages.list.filter((pg) => match(pg.title)).slice(0, 5).forEach((pg) =>
    add({ key: `pg${pg.id}`, label: `${pg.icon} ${pg.title || "Senza titolo"}`, hint: "Pagina", Icon: FileText, run: go(`/pagine?id=${pg.id}`) }),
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
  // ricerca fuori dall'hub (sempre in fondo, anche se l'elenco è lungo)
  rows.push(...webRows(q.trim()));
  return rows;
}
