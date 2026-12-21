"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import EventDetail from "./EventDetail";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { iso, parseIso } from "@/lib/agenda";
import { apiFetch } from "@/lib/apiFetch";
import { useGoogleStatus } from "@/lib/google-client";
import { todayIso } from "@/lib/budget";
import ConnectGoogle from "@/components/google/ConnectGoogle";
import { useCalendarSync } from "./GoogleCalendarSync";
import { FEED_COLORS, useCalendarEvents, type CalEvent } from "./useEvents";
import PeoplePicker from "@/components/people/PeoplePicker";

const WEEKDAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
type View = "mese" | "settimana" | "3giorni";
const VIEWS: { id: View; label: string }[] = [
  { id: "mese", label: "Mese" },
  { id: "settimana", label: "Settimana" },
  { id: "3giorni", label: "3 giorni" },
];
const HOUR_PX = 52;

const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

export default function CalendarPage() {
  const { state } = useHub();
  const { status } = useGoogleStatus();
  const sync = useCalendarSync();
  const [view, setView] = useState<View>("mese");
  const [anchor, setAnchor] = useState(todayIso()); // giorno di riferimento della vista
  const [selected, setSelected] = useState(todayIso());
  const [refresh, setRefresh] = useState(0);
  const today = todayIso();
  const params = useSearchParams();
  const router = useRouter();
  const openId = params.get("evento");
  const closeDetail = () => router.replace("/calendario", { scroll: false });
  // aperto da un link con il giorno: il calendario si posiziona lì
  const [seenDay, setSeenDay] = useState<string | null>(null);
  const linkDay = params.get("giorno");
  if (linkDay && linkDay !== seenDay && /^\d{4}-\d{2}-\d{2}$/.test(linkDay)) {
    setSeenDay(linkDay);
    setAnchor(linkDay);
    setSelected(linkDay);
  }
  const [googleMsg, setGoogleMsg] = useState("");
  async function deleteGoogle(e: CalEvent) {
    if (!e.googleUid) return;
    const r = await apiFetch("/api/google/calendar/event", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uid: e.googleUid }) });
    setGoogleMsg(r.ok ? `«${e.title}» eliminato da Google Calendar.` : ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Non riesco a eliminarlo.");
    setRefresh((x) => x + 1);
  }

  const a = parseIso(anchor);
  const first = new Date(a.getFullYear(), a.getMonth(), 1, 12);
  const days = useMemo(() => {
    if (view === "mese") {
      const start = mondayOf(first);
      return Array.from({ length: 42 }, (_, i) => addDays(start, i));
    }
    const start = view === "settimana" ? mondayOf(a) : a;
    return Array.from({ length: view === "settimana" ? 7 : 3 }, (_, i) => addDays(start, i));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dipende da anchor e view
  }, [anchor, view]);

  const { byDay, loading, errors } = useCalendarEvents(days[0], days[days.length - 1], refresh);

  const shift = (n: number) => {
    if (view === "mese") setAnchor(iso(new Date(a.getFullYear(), a.getMonth() + n, 1, 12)));
    else setAnchor(iso(addDays(a, n * (view === "settimana" ? 7 : 3))));
  };
  const goToday = () => {
    setAnchor(today);
    setSelected(today);
  };
  const title =
    view === "mese"
      ? first.toLocaleDateString("it-IT", { month: "long", year: "numeric" })
      : `${days[0].toLocaleDateString("it-IT", { day: "numeric", month: "short" })} – ${days[days.length - 1].toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" })}`;
  const dayEvents = byDay.get(selected) ?? [];

  return (
    <div className="page flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-4">
          <h1 className="page-title">Calendario</h1>
          <span className="text-[1.25em] font-semibold capitalize text-muted">{title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-hover p-1" role="tablist" aria-label="Vista">
            {VIEWS.map((v) => (
              <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => { setView(v.id); setAnchor(selected); }} className={`rounded-full px-3 py-1 text-[0.9em] ${view === v.id ? "bg-background font-semibold shadow-sm" : "text-muted"}`}>
                {v.label}
              </button>
            ))}
          </div>
          <button className="btn-icon h-9 w-9" onClick={() => shift(-1)} aria-label="Indietro"><ChevronLeft size={18} /></button>
          <button className="btn py-1" onClick={goToday}>Oggi</button>
          <button className="btn-icon h-9 w-9" onClick={() => shift(1)} aria-label="Avanti"><ChevronRight size={18} /></button>
          <button className="btn py-1" onClick={() => setRefresh((r) => r + 1)} disabled={loading}>{loading ? "Aggiorno…" : "Aggiorna"}</button>
        </div>
      </header>
      {Object.keys(errors).length > 0 && (
        <p className="text-[0.9em] text-critical">⚠ Non riesco a leggere: {Object.keys(errors).map((k) => (k === "google" ? "Google Calendar" : state.calendar.feeds.find((f) => f.id === k)?.name)).join(", ")}</p>
      )}

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        {view === "mese" ? (
          <MonthGrid days={days} month={first.getMonth()} byDay={byDay} selected={selected} today={today} onSelect={setSelected} />
        ) : (
          <TimeGrid days={days} byDay={byDay} selected={selected} today={today} onSelect={setSelected} />
        )}

        <aside className="flex flex-col gap-4">
          <section className="card">
            <h2 className="mb-2 font-semibold capitalize">{parseIso(selected).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</h2>
            {dayEvents.length === 0 ? <p className="text-muted">Niente in programma.</p> : (
              <ul className="flex flex-col gap-2">
                {dayEvents.map((e) => (
                  <li key={e.key} className="group flex gap-2">
                    <span className="mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.color }} />
                    <div className={`min-w-0 flex-1 ${e.done ? "line-through opacity-60" : ""}`}>
                      <div className="font-medium">
                        {e.time && <span className="tabular-nums">{e.time}{e.end && `–${e.end}`} · </span>}
                        {e.href ? <Link href={e.href} className="hover:underline">{e.title}</Link> : e.title}
                      </div>
                      <div className="text-[0.85em] text-muted">{e.source}{e.also?.length ? ` (anche in ${e.also.join(", ")})` : ""}{e.detail ? ` · ${e.detail}` : ""}</div>
                    </div>
                    {e.href?.startsWith("/calendario?evento=") && (
                      <Link href={e.href} className="btn-icon h-8 w-8 shrink-0 opacity-60 hover:opacity-100" aria-label={`Apri o elimina ${e.title}`} title="Apri per modificare o eliminare">
                        <Trash2 size={15} />
                      </Link>
                    )}
                    {e.googleUid && <DeleteGoogle e={e} onDelete={deleteGoogle} />}
                  </li>
                ))}
              </ul>
            )}
            {googleMsg && <p className="mt-2 text-[0.88em]" role="status">{googleMsg}</p>}
            <NewEvent date={selected} />
          </section>

          <section className="card flex flex-col gap-3">
            <h2 className="font-semibold">Google Calendar</h2>
            <ConnectGoogle what="i tuoi appuntamenti e sincronizzare le scadenze" />
            {status?.connected && (
              <div className="text-[0.9em]">
                <p>Le scadenze, le cedole e i promemoria dell&apos;hub vengono copiati nel calendario Google “Hub personale”, con gli avvisi di Google anche sul telefono.</p>
                <p className="mt-1 text-muted">
                  {sync.status === "sync" ? "Sincronizzo…" : sync.status === "ok" ? `Ultima sincronizzazione: ${sync.message}` : sync.status === "errore" ? `⚠ ${sync.message}` : "In attesa di modifiche."}
                </p>
                <button className="btn mt-2 py-1" onClick={sync.syncNow}>Sincronizza ora</button>
              </div>
            )}
          </section>

          <Subscribe />
          <Feeds />
        </aside>
      </div>
      {openId && <EventDetail id={openId} day={linkDay} onClose={closeDetail} />}
    </div>
  );
}

/** Eliminare un evento di Google Calendar chiede una conferma (non si può annullare). */
function DeleteGoogle({ e, onDelete }: { e: CalEvent; onDelete: (e: CalEvent) => void }) {
  const [ask, setAsk] = useState(false);
  return ask ? (
    <span className="flex shrink-0 items-center gap-1 text-[0.82em]">
      <button className="rounded-md bg-red-600 px-2 py-1 font-semibold text-white" onClick={() => onDelete(e)}>Elimina</button>
      <button className="rounded-md px-2 py-1 hover:bg-hover" onClick={() => setAsk(false)}>No</button>
    </span>
  ) : (
    <button className="btn-icon h-8 w-8 shrink-0 opacity-60 hover:opacity-100" onClick={() => setAsk(true)} aria-label={`Elimina ${e.title} da Google Calendar`} title="Elimina da Google Calendar">
      <Trash2 size={15} />
    </button>
  );
}

function EventChip({ e }: { e: CalEvent }) {
  return (
    <span className={`flex items-center gap-1 truncate text-[0.74em] leading-tight ${e.done ? "line-through opacity-50" : ""}`}>
      <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: e.color }} />
      <span className="truncate">{e.time && `${e.time} `}{e.title}</span>
    </span>
  );
}

function MonthGrid({ days, month, byDay, selected, today, onSelect }: { days: Date[]; month: number; byDay: Map<string, CalEvent[]>; selected: string; today: string; onSelect: (d: string) => void }) {
  return (
    <section className="card p-2">
      <div className="grid grid-cols-7 text-center text-[0.85em] text-muted">
        {WEEKDAYS.map((w) => <div key={w} className="py-1">{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const k = iso(d);
          const ev = byDay.get(k) ?? [];
          return (
            <button
              key={k}
              onClick={() => onSelect(k)}
              className={`flex min-h-28 flex-col gap-0.5 rounded-xl p-1.5 text-left align-top ${selected === k ? "bg-background ring-2 ring-primary" : "bg-background/60"} ${d.getMonth() !== month ? "opacity-45" : ""} hover:bg-hover`}
              aria-label={`${d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}, ${ev.length} eventi`}
            >
              <span className={`mb-0.5 self-start rounded-full px-1.5 text-[0.85em] ${k === today ? "bg-accent font-bold text-primary-fg" : ""}`}>{d.getDate()}</span>
              {ev.slice(0, 4).map((e) => <EventChip key={e.key} e={e} />)}
              {ev.length > 4 && <span className="text-[0.72em] text-muted">+{ev.length - 4} altri</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Vista a colonne con griglia oraria (settimana o 3 giorni), come Woday. */
function TimeGrid({ days, byDay, selected, today, onSelect }: { days: Date[]; byDay: Map<string, CalEvent[]>; selected: string; today: string; onSelect: (d: string) => void }) {
  const keys = days.map(iso);
  const timed = keys.flatMap((k) => (byDay.get(k) ?? []).filter((e) => e.time));
  const startH = Math.min(7, ...timed.map((e) => Math.floor(minutes(e.time) / 60)));
  const endH = Math.max(22, ...timed.map((e) => Math.ceil(minutes(e.end || e.time) / 60) + 1));
  const hours = Array.from({ length: Math.min(24, endH) - startH }, (_, i) => startH + i);
  const cols = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` };
  const [nowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());

  return (
    <section className="card overflow-hidden p-0">
      <div className="grid border-b border-line" style={cols}>
        <div />
        {days.map((d, i) => (
          <button key={keys[i]} onClick={() => onSelect(keys[i])} className={`flex flex-col items-center gap-0.5 py-2 hover:bg-hover ${selected === keys[i] ? "bg-hover" : ""}`}>
            <span className="text-[0.8em] uppercase text-muted">{d.toLocaleDateString("it-IT", { weekday: "short" })}</span>
            <span className={`flex h-8 min-w-8 items-center justify-center rounded-full px-1 text-[1.15em] font-semibold ${keys[i] === today ? "bg-accent text-primary-fg" : ""}`}>{d.getDate()}</span>
          </button>
        ))}
      </div>
      <div className="grid border-b border-line" style={cols}>
        <div className="px-1 py-1.5 text-right text-[0.7em] text-muted">tutto il giorno</div>
        {keys.map((k) => (
          <div key={k} className="flex min-h-8 flex-col gap-0.5 border-l border-line p-1">
            {(byDay.get(k) ?? []).filter((e) => !e.time).map((e) => <EventBlock key={e.key} e={e} />)}
          </div>
        ))}
      </div>
      <div className="max-h-[70vh] overflow-y-auto">
        <div className="relative grid" style={cols}>
          <div>
            {hours.map((h) => (
              <div key={h} className="pr-2 text-right text-[0.72em] tabular-nums text-muted" style={{ height: HOUR_PX }}>{String(h).padStart(2, "0")}:00</div>
            ))}
          </div>
          {keys.map((k) => {
            const ev = (byDay.get(k) ?? []).filter((e) => e.time);
            // colonne affiancate per gli eventi sovrapposti
            const lanes: number[] = [];
            const placed = ev.map((e) => {
              const s = minutes(e.time);
              const en = e.end ? Math.max(minutes(e.end), s + 20) : s + 45;
              let lane = lanes.findIndex((end) => end <= s);
              if (lane < 0) lane = lanes.push(en) - 1;
              else lanes[lane] = en;
              return { e, s, en, lane };
            });
            const n = Math.max(1, lanes.length);
            return (
              <div key={k} className="relative border-l border-line" onClick={() => onSelect(k)}>
                {hours.map((h) => <div key={h} className="border-t border-line/70" style={{ height: HOUR_PX }} />)}
                {k === today && nowMin >= startH * 60 && (
                  <div className="pointer-events-none absolute right-0 left-0 z-10 border-t-2 border-accent" style={{ top: ((nowMin - startH * 60) / 60) * HOUR_PX }} />
                )}
                {placed.map(({ e, s, en, lane }) => (
                  <div
                    key={e.key}
                    className="absolute overflow-hidden px-0.5"
                    style={{ top: ((s - startH * 60) / 60) * HOUR_PX + 1, height: Math.max(22, ((en - s) / 60) * HOUR_PX - 2), left: `${(lane / n) * 100}%`, width: `${100 / n}%` }}
                  >
                    <EventBlock e={e} tall />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function EventBlock({ e, tall = false }: { e: CalEvent; tall?: boolean }) {
  const body = (
    <>
      <div className="truncate font-medium">{e.title}</div>
      {tall && <div className="truncate opacity-75">{e.time}{e.end && `–${e.end}`} · {e.source}</div>}
    </>
  );
  const cls = `block h-full rounded-lg border-l-[3px] px-1.5 py-0.5 text-[0.74em] leading-tight ${e.done ? "line-through opacity-50" : ""}`;
  const style = { borderColor: e.color, background: `color-mix(in srgb, ${e.color} 16%, var(--background))` };
  return e.href ? (
    <Link href={e.href} className={`${cls} hover:brightness-95`} style={style} title={e.title} onClick={(ev) => ev.stopPropagation()}>{body}</Link>
  ) : (
    <div className={cls} style={style} title={`${e.title}${e.detail ? ` · ${e.detail}` : ""}`}>{body}</div>
  );
}

function NewEvent({ date }: { date: string }) {
  const { update } = useHub();
  const router = useRouter();
  const { status } = useGoogleStatus();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [where, setWhere] = useState<"hub" | "google">("hub");
  const [people, setPeople] = useState<string[]>([]);
  const [msg, setMsg] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (where === "google" && status?.connected) {
      const r = await apiFetch("/api/google/calendar/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), date, time }) });
      const d = await r.json();
      setMsg(r.ok ? "Aggiunto a Google Calendar." : d.error);
    } else {
      const id = newId();
      update((s) => ({
        ...s,
        notifications: {
          ...s.notifications,
          deadlines: [...s.notifications.deadlines, { id, title: title.trim(), kind: "promemoria", amount: null, date, time, repeat: "no", remindDays: 0, note: "", done: [], people }],
        },
      }));
      setMsg("");
      setPeople([]);
      router.replace(`/calendario?evento=${id}&giorno=${date}`, { scroll: false });
    }
    setTitle("");
    setTime("");
  }

  return (
    <form onSubmit={add} className="mt-4 flex flex-col gap-2 border-t border-line pt-3">
      <div className="font-medium">Nuovo evento in questo giorno</div>
      <input className="input" placeholder="Es. Visita medica" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titolo evento" />
      <div className="flex flex-wrap gap-2">
        <input type="time" className="input w-32" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Ora" />
        {status?.connected && (
          <select className="input min-w-0 flex-1" value={where} onChange={(e) => setWhere(e.target.value as "hub" | "google")} aria-label="Dove salvarlo">
            <option value="hub">Promemoria dell&apos;hub</option>
            <option value="google">Google Calendar</option>
          </select>
        )}
        <button className="btn btn-primary">Aggiungi</button>
      </div>
      {where === "hub" && <PeoplePicker value={people} onChange={setPeople} title="Con chi (lo vedranno nel loro calendario)" />}
      {msg && <p className="text-[0.9em]" role="status">{msg}</p>}
    </form>
  );
}

function Subscribe() {
  const { state, update, cloudEnabled: cloud } = useHub();
  const [copied, setCopied] = useState(false);
  const token = state.calendar.token;
  const url = token && typeof window !== "undefined" ? `${window.location.origin}/api/calendar/ics?t=${token}` : "";

  const generate = () => {
    const t = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
    update((s) => ({ ...s, calendar: { ...s.calendar, token: t } }));
  };

  return (
    <section className="card flex flex-col gap-2">
      <h2 className="font-semibold">Apple Calendario e altri</h2>
      {!cloud ? (
        <p className="text-muted">Disponibile dopo aver attivato l&apos;accesso con Google sul sito.</p>
      ) : !token ? (
        <>
          <p className="text-[0.9em]">Crea un indirizzo personale per vedere le scadenze dell&apos;hub in Apple Calendario (iPhone, iPad, Mac) o in qualsiasi altro calendario.</p>
          <button className="btn self-start" onClick={generate}>Crea indirizzo calendario</button>
        </>
      ) : (
        <>
          <input className="input text-[0.85em]" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Indirizzo calendario" />
          <div className="flex flex-wrap gap-2">
            <button className="btn py-1" onClick={() => { navigator.clipboard.writeText(url); setCopied(true); }}>{copied ? "Copiato ✓" : "Copia"}</button>
            <a className="btn py-1" href={url.replace(/^https?:/, "webcal:")}>Aggiungi ad Apple Calendario</a>
            <button className="btn py-1" onClick={generate} title="Il vecchio indirizzo smetterà di funzionare">Rigenera</button>
          </div>
          <p className="text-[0.85em] text-muted">
            Su iPhone: Impostazioni › Calendario › Account › Aggiungi account › Altro › Aggiungi calendario sottoscritto, e incolla l&apos;indirizzo. Si aggiorna da solo. È personale: non condividerlo.
          </p>
        </>
      )}
    </section>
  );
}

function Feeds() {
  const { state, update } = useHub();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    update((s) => ({
      ...s,
      calendar: { ...s.calendar, feeds: [...s.calendar.feeds, { id: newId(), name: name.trim() || "Calendario", url: url.trim(), color: FEED_COLORS[s.calendar.feeds.length % FEED_COLORS.length] }] },
    }));
    setName("");
    setUrl("");
  };
  return (
    <section className="card flex flex-col gap-2">
      <h2 className="font-semibold">Mostra altri calendari</h2>
      <p className="text-[0.85em] text-muted">
        Incolla l&apos;indirizzo iCal di un calendario: da iCloud (Calendario › condividi › Calendario pubblico), da Google (Impostazioni del calendario › Indirizzo segreto in formato iCal) o da Outlook.
      </p>
      {state.calendar.feeds.map((f) => (
        <div key={f.id} className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-full" style={{ background: f.color }} />
          <span className="flex-1 truncate">{f.name}</span>
          <button className="btn-icon" onClick={() => update((s) => ({ ...s, calendar: { ...s.calendar, feeds: s.calendar.feeds.filter((x) => x.id !== f.id) } }))} aria-label={`Togli ${f.name}`}>✕</button>
        </div>
      ))}
      <form onSubmit={add} className="flex flex-col gap-2">
        <input className="input" placeholder="Nome, es. Famiglia" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome calendario" />
        <input className="input" placeholder="webcal://… oppure https://….ics" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Indirizzo iCal" />
        <button className="btn self-start">Aggiungi calendario</button>
      </form>
    </section>
  );
}
