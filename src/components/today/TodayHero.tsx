"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Package, Plus, RefreshCw, Sparkles } from "lucide-react";
import { useHub } from "@/lib/store";
import { iso, todayIso } from "@/lib/work";
import { apiFetch } from "@/lib/apiFetch";
import TaskRow from "@/components/tasks/TaskRow";
import TaskComposer from "@/components/tasks/TaskComposer";
import TopNews from "./TopNews";
import DayLoad from "./DayLoad";
import { useDayContext, type DayContext } from "./useDayContext";
import { writeDay } from "./summaryText";
import { personalNotes } from "./personal";
import { topSections } from "@/lib/usage";
import { useCalendarEvents, type CalEvent } from "@/components/calendar/useEvents";
import { openLauncher } from "@/components/launcher/QuickLauncher";
import { useShipments } from "@/components/parcels/useShipments";
import { effectiveStatus, mergeShipments } from "@/lib/shipments";
import type { Task } from "@/lib/types";

const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const AI_CACHE = "hub:ai-giornata";
const MAX_REFRESH = 10; // aggiornamenti manuali del riassunto IA al giorno, per utente

function greetingWord() {
  const h = new Date().getHours();
  return h < 13 ? "Buongiorno" : h < 18 ? "Buon pomeriggio" : "Buonasera";
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Riassunto a regole, usato quando l'IA non è configurata. */
interface Extra extends Omit<DayContext, "ready"> {
  spedizioni: { negozio: string; stato: string }[];
}


export default function TodayHero() {
  const { state, update } = useHub();
  const router = useRouter();
  const [today, setToday] = useState("");
  const [selected, setSelected] = useState("");
  const [hello, setHello] = useState("");
  const [offset, setOffset] = useState(0); // spostamento della striscia dei giorni, in settimane

  useEffect(() => {
    const t = todayIso();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dipende da data e ora locali
    setToday(t);
    setSelected(t);
    setHello(greetingWord());
  }, []);

  const base = today ? new Date(today + "T12:00:00") : new Date(0);
  const stripStart = addDays(base, -2 + offset * 7);
  const strip = Array.from({ length: 14 }, (_, i) => addDays(stripStart, i));
  const { byDay } = useCalendarEvents(strip[0], strip[13]);
  const { shipments } = useShipments();

  const tasksById = useMemo(() => new Map(state.work.tasks.map((t) => [t.id, t])), [state.work.tasks]);
  const dayEvents = byDay.get(selected) ?? [];
  const dayTasks = dayEvents.filter((e) => e.kind === "attivita").map((e) => tasksById.get(e.refId!)).filter((t): t is Task => !!t);
  const otherEvents = dayEvents.filter((e) => e.kind !== "attivita");
  const overdue = state.work.tasks.filter((t) => t.status !== "fatta" && t.due && t.due < today && t.repeat === "no");
  const undated = state.work.tasks.filter((t) => t.status !== "fatta" && !t.due);

  const habits = dayTasks.filter((t) => t.habit);
  const important = dayTasks.filter((t) => t.priority >= 2 && t.status !== "fatta").length + otherEvents.filter((e) => e.important && !e.done).length;
  const appointments = otherEvents.filter((e) => e.kind !== "nota");
  const isToday = selected === today;
  const sel = selected ? new Date(selected + "T12:00:00") : base;
  const name = state.settings.userName;
  const parcels = mergeShipments(state.parcels, shipments).filter((p) => {
    const st = effectiveStatus(p).status;
    return st === "in-consegna" || st === "ritiro";
  });

  const parcelKey = parcels.map((p) => `${p.merchant}|${effectiveStatus(p).status}`).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- dipende solo da negozio e stato
  const parcelNotes = useMemo(() => parcels.map((p) => ({ negozio: p.merchant, stato: effectiveStatus(p).status === "ritiro" ? "da ritirare" : "in consegna oggi" })), [parcelKey]);
  const moveTo = (id: string) => update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.map((x) => (x.id === id ? { ...x, due: selected } : x)) } }));

  if (!today) return <div className="min-h-64" />;

  return (
    <div className="flex flex-col gap-5">
      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="page-title capitalize">{isToday ? "Oggi" : sel.toLocaleDateString("it-IT", { weekday: "long" })}</h1>
            <p className="text-muted capitalize">{sel.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          </div>
          <div className="flex items-center gap-4">
            <Clock />
            <button className="btn" onClick={() => openLauncher()}><Plus size={16} /> Crea…</button>
          </div>
        </div>

        {/* striscia dei giorni */}
        <div className="flex items-center gap-1">
          <button className="btn-icon h-9 w-9 shrink-0" onClick={() => setOffset((o) => o - 1)} aria-label="Settimana precedente"><ChevronLeft size={18} /></button>
          <div className="grid flex-1 grid-cols-7 gap-1 lg:grid-cols-14" data-tour="giorni">
            {strip.map((d, i) => {
              const k = iso(d);
              const n = (byDay.get(k) ?? []).filter((e) => !e.done).length;
              const on = k === selected;
              return (
                <button
                  key={k}
                  onClick={() => setSelected(k)}
                  className={`flex flex-col items-center rounded-2xl py-2 ${i >= 7 ? "hidden lg:flex" : ""} ${on ? "bg-foreground text-background" : "hover:bg-hover"}`}
                  aria-label={`${d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}${n ? `, ${n} cose` : ""}`}
                  aria-pressed={on}
                >
                  <span className={`text-[0.75em] uppercase ${on ? "" : "text-muted"}`}>{d.toLocaleDateString("it-IT", { weekday: "short" }).slice(0, 3)}</span>
                  <span className={`text-[1.2em] font-semibold ${k === today && !on ? "text-accent" : ""}`}>{d.getDate()}</span>
                  <span className={`mt-0.5 h-1.5 w-1.5 rounded-full ${n ? (on ? "bg-background" : "bg-accent") : "bg-transparent"}`} />
                </button>
              );
            })}
          </div>
          <button className="btn-icon h-9 w-9 shrink-0" onClick={() => setOffset((o) => o + 1)} aria-label="Settimana successiva"><ChevronRight size={18} /></button>
          {(offset !== 0 || !isToday) && <button className="btn py-1 text-[0.9em]" onClick={() => { setOffset(0); setSelected(today); }}>Oggi</button>}
        </div>

        {/* frase di riepilogo */}
        <p className="rounded-2xl bg-surface px-5 py-4 text-[1.15em] leading-relaxed">
          {hello}{name ? `, ${name}` : ""}. {isToday ? "Oggi hai" : "Quel giorno hai"}{" "}
          <Pill color="var(--info)">{plural(appointments.length, "evento", "eventi")}</Pill>{" "}
          <Pill color="var(--warning)">{plural(habits.length, "abitudine", "abitudini")}</Pill> e{" "}
          <Pill color="var(--danger)">{plural(important, "cosa importante", "cose importanti")}</Pill>
          {isToday && overdue.length > 0 && <>, più <Pill color="var(--text-secondary)">{plural(overdue.length, "arretrato", "arretrati")}</Pill></>}.
        </p>

        {isToday && parcels.length > 0 && (
          <Link href="/spedizioni" className="flex items-center gap-2 self-start rounded-full bg-accent/10 px-4 py-1.5 font-medium text-accent hover:bg-accent/15">
            <Package size={16} aria-hidden /> {parcels.length === 1 ? `${parcels[0].merchant}: ${effectiveStatus(parcels[0]).status === "ritiro" ? "pacco pronto per il ritiro" : "pacco in consegna oggi"}` : `${parcels.length} pacchi in consegna o da ritirare`}
          </Link>
        )}

        <AiSummary day={selected} isToday={isToday} events={dayEvents} tasks={dayTasks} overdue={isToday ? overdue : []} parcels={parcelNotes} />

      </section>
      {isToday && (
        <div className="min-w-0">
          <TopNews />
        </div>
      )}
      <section className="flex min-w-0 flex-col gap-4">

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card flex flex-col gap-1 self-start" data-tour="attivita-oggi">
            <h2 className="mb-1 flex items-center justify-between font-semibold">
              Attività <Link href="/attivita" className="text-[0.85em] font-normal text-muted hover:underline">Tutte</Link>
            </h2>
            {isToday && <DayLoad />}
            <TaskComposer due={selected} placeholder={`Aggiungi un'attività ${isToday ? "per oggi" : "per questo giorno"}…`} />
            <div className="mt-1 text-[0.8em] font-semibold uppercase tracking-wide text-muted">{isToday ? "Oggi" : "Questo giorno"}</div>
            {dayTasks.length === 0 ? <p className="px-2 py-1 text-muted">Nessuna attività.</p> : dayTasks.map((t) => <TaskRow key={t.id} task={t} onOpen={() => router.push(`/attivita?id=${t.id}`)} />)}
            {isToday && overdue.length > 0 && <div className="mt-2 text-[0.8em] font-semibold uppercase tracking-wide text-critical">Rimaste indietro</div>}
            {isToday && overdue.map((t) => <Movable key={t.id} t={t} label="Sposta a oggi" onMove={() => moveTo(t.id)} onOpen={() => router.push(`/attivita?id=${t.id}`)} />)}
            {undated.length > 0 && <div className="mt-2 text-[0.8em] font-semibold uppercase tracking-wide text-muted">Senza data</div>}
            {undated.slice(0, 12).map((t) => <Movable key={t.id} t={t} label={isToday ? "Fai oggi" : "Metti in questo giorno"} onMove={() => moveTo(t.id)} onOpen={() => router.push(`/attivita?id=${t.id}`)} />)}
            {undated.length > 12 && <Link href="/attivita" className="px-2 text-[0.9em] text-muted hover:underline">Altre {undated.length - 12} senza data…</Link>}
          </div>
          <div className="card">
            <h2 className="mb-2 flex items-center justify-between font-semibold">
              Agenda <Link href="/calendario" className="text-[0.85em] font-normal text-muted hover:underline">Calendario</Link>
            </h2>
            {otherEvents.length === 0 ? <p className="text-muted">Niente in calendario.</p> : (
              <ul className="flex flex-col">
                {otherEvents.map((e) => (
                  <li key={e.key}>
                    <Link href={e.href ?? "/calendario"} className={`flex items-start gap-3 rounded-xl px-2 py-1.5 hover:bg-hover ${e.done ? "opacity-50 line-through" : ""}`}>
                      <span className="w-12 shrink-0 pt-0.5 text-[0.85em] tabular-nums text-muted">{e.time || "—"}</span>
                      <span className="mt-1 h-full min-h-5 w-1 shrink-0 rounded-full" style={{ background: e.color }} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{e.title}</span>
                        <span className="block truncate text-[0.82em] text-muted">{e.source}{e.end ? ` · fino alle ${e.end}` : ""}{e.detail ? ` · ${e.detail}` : ""}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

    </div>
  );
}

/** Ora corrente, in alto accanto alla data. */
function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ora corrente solo lato client
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  return (
    <time dateTime={now.toISOString()} className="text-[2.2em] font-semibold leading-none tabular-nums" aria-label={`Sono le ${now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`}>
      {now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
    </time>
  );
}

function Pill({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="mx-0.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 align-baseline text-[0.85em] font-semibold" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color: "var(--text-primary)", boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 45%, transparent)` }}>
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {children}
    </span>
  );
}

/** Riga di attività con il pulsante per metterla nel giorno scelto (sempre visibile: niente solo-al-passaggio). */
function Movable({ t, label, onMove, onOpen }: { t: Task; label: string; onMove: () => void; onOpen: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
        <TaskRow task={t} onOpen={onOpen} />
      </div>
      <button className="shrink-0 rounded-full bg-hover px-2.5 py-0.5 text-[0.8em] hover:bg-primary/15" onClick={onMove}>
        {label}
      </button>
    </div>
  );
}

interface Cached {
  day: string;
  hash: string;
  text: string;
  at?: number; // quando è stato scritto
}

/** Riassunto della giornata: IA gratuita (Groq) se configurata, altrimenti a regole. */
function AiSummary({ day, isToday, events, tasks, overdue, parcels }: { day: string; isToday: boolean; events: CalEvent[]; tasks: Task[]; overdue: Task[]; parcels: { negozio: string; stato: string }[] }) {
  const { state, update } = useHub();
  const ctx = useDayContext(day, isToday);
  const [hour, setHour] = useState(12);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const upd = () => {
      setHour(new Date().getHours());
      setNow(Date.now());
    };
    upd();
    const t = setInterval(upd, 10 * 60 * 1000);
    return () => clearInterval(t);
  }, []);
  const extra: Extra = useMemo(() => ({ spedizioni: isToday ? parcels : [], sport: ctx.sport, giochi: ctx.giochi }), [isToday, parcels, ctx.sport, ctx.giochi]);
  const perTe = useMemo(() => personalNotes(state, day, isToday, now), [state, day, isToday, now]);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [cache, setCache] = useState<Cached | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const payload = useMemo(
    () => ({
      data: day,
      ora_attuale: `${hour}:00`,
      nome: state.settings.userName || undefined,
      lavoro: {
        giornata: events.filter((e) => e.key.startsWith("l:")).map((e) => e.title + (e.time ? ` ${e.time}${e.end ? `-${e.end}` : ""}` : "")),
        turni: events.filter((e) => e.key.startsWith("w:")).map((e) => `${e.time}-${e.end}`),
      },
      festivita: events.filter((e) => e.source === "Festività").map((e) => e.title),
      appuntamenti: events.filter((e) => e.kind !== "attivita" && !e.key.startsWith("w:") && !e.key.startsWith("l:") && e.source !== "Festività" && e.source !== "Sport").map((e) => ({ titolo: e.title, ora: e.time || "tutto il giorno", fine: e.end || undefined, tipo: e.source, dove: e.detail?.startsWith("📍") ? e.detail.replace("📍 ", "") : undefined, fatto: e.done || undefined })),
      attivita: tasks.map((t) => ({ titolo: t.title, ora: t.time || undefined, dove: t.location || undefined, priorita: ["nessuna", "bassa", "media", "alta"][t.priority], abitudine: t.habit || undefined, fatta: t.status === "fatta" || t.history.includes(day) || undefined, sottoattivita: t.subtasks.length ? `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length}` : undefined })),
      in_ritardo: overdue.map((t) => ({ titolo: t.title, dal: t.due })),
      spedizioni_in_arrivo: extra.spedizioni.length ? extra.spedizioni : undefined,
      sport_squadre_preferite: extra.sport.length ? extra.sport : undefined,
      giochi_settimana_scorsa: extra.giochi ?? undefined,
      per_te: perTe.length ? perTe.map((p) => p.testo) : undefined,
      sezioni_che_usa_di_piu: topSections(state).filter((k) => k !== "oggi"),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- state serve solo per le sezioni più usate
    [day, events, tasks, overdue, state.settings.userName, extra, hour, perTe, state.usage],
  );
  const hash = JSON.stringify(payload);

  useEffect(() => {
    let alive = true;
    fetch("/api/ai/giornata")
      .then((r) => r.json())
      .then((d: { available?: boolean }) => alive && setAvailable(!!d.available))
      .catch(() => alive && setAvailable(false));
    try {
      const c = JSON.parse(localStorage.getItem(AI_CACHE) ?? "null") as Cached | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura della cache locale
      if (c) setCache(c);
    } catch {}
    return () => {
      alive = false;
    };
  }, []);

  const used = state.aiUsage?.day === todayIso() ? state.aiUsage.n : 0;
  const left = Math.max(0, MAX_REFRESH - used);

  async function generate(manual = false) {
    if (manual && left <= 0) return;
    setBusy(true);
    setErr("");
    try {
      const r = await apiFetch("/api/ai/giornata", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ day: payload }) });
      const d = (await r.json()) as { text?: string; error?: string };
      if (!r.ok || !d.text) throw new Error(d.error || "Nessuna risposta");
      const c = { day, hash, text: d.text, at: Date.now() };
      if (manual) update((st) => ({ ...st, aiUsage: { day: todayIso(), n: (st.aiUsage?.day === todayIso() ? st.aiUsage.n : 0) + 1 } }));
      setCache(c);
      localStorage.setItem(AI_CACHE, JSON.stringify(c));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Errore");
    } finally {
      setBusy(false);
    }
  }

  const aiText = available && cache?.day === day ? cache.text : "";
  const stale = aiText && cache?.hash !== hash;
  const text = aiText || writeDay({ isToday, events, tasks, overdue, spedizioni: extra.spedizioni, sport: extra.sport, giochi: extra.giochi, perTe: perTe.map((p) => p.testo), hour });

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line px-5 py-3" data-tour="riassunto">
      <Sparkles size={18} className="mt-1 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="leading-relaxed">{busy && !aiText ? "Preparo il riassunto…" : text}</p>
        <p className="mt-1 text-[0.8em] text-muted">
          {available ? (aiText ? (stale ? "Riassunto IA: qualcosa è cambiato da quando l'ho scritto." : "Riassunto scritto dall'IA.") : "Riassunto scritto dall'hub con i tuoi dati.") : "Riassunto scritto dall'hub con i tuoi dati. Per farlo scrivere all'IA (gratis) vedi la guida «IA gratuita»."}
          {err && <span className="text-critical"> {err}</span>}
        </p>
      </div>
      {available && !aiText && isToday && (
        <button className="flex shrink-0 items-center gap-1.5 rounded-full bg-hover px-3 py-1 text-[0.85em] hover:bg-primary/15 disabled:opacity-50" onClick={() => void generate(true)} disabled={busy || left <= 0} title={left > 0 ? `Ancora ${left} volte oggi` : "Hai usato i 10 riassunti IA di oggi"}>
          <Sparkles size={14} className={busy ? "animate-pulse" : ""} /> {busy ? "Scrivo…" : "Scrivi con l'IA"}
        </button>
      )}
      {available && aiText && (
        <button className="btn-icon h-8 w-8 shrink-0" onClick={() => void generate(true)} disabled={busy || left <= 0} aria-label="Rifai il riassunto con l'IA" title={left > 0 ? `Rifai il riassunto con l'IA (ancora ${left} oggi)` : "Hai usato i 10 aggiornamenti di oggi: domani si riparte"}>
          <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
        </button>
      )}
    </div>
  );
}
