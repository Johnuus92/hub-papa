"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { agenda, iso, parseIso } from "@/lib/agenda";
import { apiFetch } from "@/lib/apiFetch";
import { useMultiJson } from "@/lib/fetcher";
import { useGoogleStatus } from "@/lib/google-client";
import { formatEur, todayIso } from "@/lib/budget";
import type { IcsEvent } from "@/lib/ics";
import ConnectGoogle from "@/components/google/ConnectGoogle";
import { useCalendarSync } from "./GoogleCalendarSync";

interface CalEvent {
  key: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  source: string;
  color: string;
  detail?: string;
}

const WEEKDAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const HUB_COLORS: Record<string, string> = { scadenza: "#ec4647", budget: "#f47230", cedola: "#008a17", promemoria: "#6a4ce2" };
const FEED_COLORS = ["#257de0", "#00b894", "#ee7fac", "#f2a600"];

function toLocal(e: IcsEvent): { date: string; time: string } {
  if (e.allDay) return { date: e.start.slice(0, 10), time: "" };
  const d = e.start.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(e.start) ? new Date(e.start) : new Date(e.start);
  return { date: iso(d), time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` };
}

export default function CalendarPage() {
  const { state, update, cloudEnabled } = useHub();
  const { status } = useGoogleStatus();
  const sync = useCalendarSync();
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [selected, setSelected] = useState(todayIso());
  const [refresh, setRefresh] = useState(0);

  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1, 12);
  const gridStart = new Date(first);
  gridStart.setDate(1 - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });
  const from = days[0];
  const to = days[41];
  const range = `from=${iso(from)}&to=${iso(new Date(to.getTime() + 86400000))}`;

  const entries = useMemo(() => {
    const e = state.calendar.feeds.map((f) => ({ key: f.id, url: `/api/ics?url=${encodeURIComponent(f.url)}&${range}` }));
    if (status?.connected) e.push({ key: "google", url: `/api/google/calendar?${range}` });
    return e;
  }, [state.calendar.feeds, status?.connected, range]);
  const ext = useMultiJson<(IcsEvent & { calendar?: string; color?: string | null })[]>(entries, refresh);

  const events = useMemo(() => {
    const out: CalEvent[] = agenda(state, from, to).map((i) => ({
      key: i.key,
      title: `${i.title}${i.amount != null ? ` ${i.sign < 0 ? "−" : "+"}${formatEur(i.amount)}` : ""}`,
      date: i.date,
      time: i.time,
      source: { scadenza: "Scadenza", budget: "Budget", cedola: "Cedola", promemoria: "Promemoria" }[i.source],
      color: HUB_COLORS[i.source],
      detail: i.note,
    }));
    state.calendar.feeds.forEach((f, idx) => {
      for (const e of ext.results[f.id] ?? []) {
        const l = toLocal(e);
        out.push({ key: `${f.id}:${e.uid}`, title: e.title, ...l, source: f.name, color: f.color || FEED_COLORS[idx % FEED_COLORS.length], detail: e.location });
      }
    });
    for (const e of ext.results.google ?? []) {
      const l = toLocal(e);
      out.push({ key: `g:${e.uid}`, title: e.title, ...l, source: e.calendar ?? "Google", color: e.color ?? "#257de0", detail: e.location });
    }
    return out.sort((a, b) => (a.date + (a.time || "00:00")).localeCompare(b.date + (b.time || "00:00")));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- from/to derivano da month
  }, [state, ext.results, month]);

  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);

  const shift = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const today = todayIso();
  const dayEvents = byDay.get(selected) ?? [];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.8em] font-semibold">Calendario</h1>
        <div className="flex items-center gap-2">
          <button className="btn-icon h-10 w-10" onClick={() => shift(-1)} aria-label="Mese precedente">◀</button>
          <div className="min-w-44 text-center text-[1.2em] font-semibold capitalize">{first.toLocaleDateString("it-IT", { month: "long", year: "numeric" })}</div>
          <button className="btn-icon h-10 w-10" onClick={() => shift(1)} aria-label="Mese successivo">▶</button>
          <button className="btn py-1" onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }}>Oggi</button>
          <button className="btn py-1" onClick={() => setRefresh((r) => r + 1)} disabled={ext.loading}>{ext.loading ? "Aggiorno…" : "Aggiorna"}</button>
        </div>
      </header>
      {Object.keys(ext.errors).length > 0 && (
        <p className="text-[0.9em] text-critical">⚠ Non riesco a leggere: {Object.keys(ext.errors).map((k) => (k === "google" ? "Google Calendar" : state.calendar.feeds.find((f) => f.id === k)?.name)).join(", ")}</p>
      )}

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <section className="card p-2">
          <div className="grid grid-cols-7 text-center text-[0.85em] text-muted">
            {WEEKDAYS.map((w) => <div key={w} className="py-1">{w}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const k = iso(d);
              const ev = byDay.get(k) ?? [];
              const out = d.getMonth() !== m - 1;
              return (
                <button
                  key={k}
                  onClick={() => setSelected(k)}
                  className={`flex min-h-24 flex-col gap-0.5 rounded-lg border p-1 text-left align-top ${selected === k ? "border-primary" : "border-line"} ${out ? "opacity-50" : ""} hover:bg-hover`}
                  aria-label={`${d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}, ${ev.length} eventi`}
                >
                  <span className={`self-start rounded-full px-1.5 text-[0.85em] ${k === today ? "bg-primary font-bold text-white" : ""}`}>{d.getDate()}</span>
                  {ev.slice(0, 3).map((e) => (
                    <span key={e.key} className="flex items-center gap-1 truncate text-[0.72em] leading-tight">
                      <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: e.color }} />
                      <span className="truncate">{e.time && `${e.time} `}{e.title}</span>
                    </span>
                  ))}
                  {ev.length > 3 && <span className="text-[0.72em] text-muted">+{ev.length - 3} altri</span>}
                </button>
              );
            })}
          </div>
        </section>

        <aside className="flex flex-col gap-4">
          <section className="card">
            <h2 className="mb-2 font-semibold capitalize">{parseIso(selected).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</h2>
            {dayEvents.length === 0 ? <p className="text-muted">Niente in programma.</p> : (
              <ul className="flex flex-col gap-2">
                {dayEvents.map((e) => (
                  <li key={e.key} className="flex gap-2">
                    <span className="mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.color }} />
                    <div>
                      <div className="font-medium">{e.time && <span className="tabular-nums">{e.time} · </span>}{e.title}</div>
                      <div className="text-[0.85em] text-muted">{e.source}{e.detail ? ` · ${e.detail}` : ""}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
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

          <Subscribe cloud={cloudEnabled} />
          <Feeds update={update} />
        </aside>
      </div>
    </div>
  );
}

function NewEvent({ date }: { date: string }) {
  const { update } = useHub();
  const { status } = useGoogleStatus();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [where, setWhere] = useState<"hub" | "google">("hub");
  const [msg, setMsg] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (where === "google" && status?.connected) {
      const r = await apiFetch("/api/google/calendar/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), date, time }) });
      const d = await r.json();
      setMsg(r.ok ? "Aggiunto a Google Calendar." : d.error);
    } else {
      update((s) => ({
        ...s,
        notifications: {
          ...s.notifications,
          deadlines: [...s.notifications.deadlines, { id: newId(), title: title.trim(), kind: "promemoria", amount: null, date, time, repeat: "no", remindDays: 0, note: "", done: [] }],
        },
      }));
      setMsg("Aggiunto ai promemoria dell'hub.");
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
      {msg && <p className="text-[0.9em]" role="status">{msg}</p>}
    </form>
  );
}

function Subscribe({ cloud }: { cloud: boolean }) {
  const { state, update } = useHub();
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

function Feeds({ update }: { update: ReturnType<typeof useHub>["update"] }) {
  const { state } = useHub();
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
