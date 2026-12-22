"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Package, Plus, RefreshCw, Search, Sparkles } from "lucide-react";
import { useHub } from "@/lib/store";
import { iso, todayIso } from "@/lib/work";
import { apiFetch } from "@/lib/apiFetch";
import { useCalendarEvents, type CalEvent } from "@/components/calendar/useEvents";
import { useShipments } from "@/components/parcels/useShipments";
import { effectiveStatus, mergeShipments } from "@/lib/shipments";
import { useDayContext } from "@/components/today/useDayContext";
import { writeDay } from "@/components/today/summaryText";
import { personalNotes } from "@/components/today/personal";
import { topSections } from "@/lib/usage";
import TopNews from "@/components/today/TopNews";
import DayLoad from "@/components/today/DayLoad";
import { MODULES } from "@/modules/registry";
import type { Task } from "@/lib/types";
import Screen from "@m/ui/Screen";
import { BarButton, Row, Section } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import TaskCell, { useTaskActions } from "@m/screens/tasks/TaskCell";
import NewTaskRow from "@m/screens/tasks/NewTaskRow";
import EventCell from "@m/screens/calendar/EventCell";

const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const WEEKS_BACK = 4;
const WEEKS = 13;

/** «Oggi»: data e striscia dei giorni, riassunto, notizie del giorno, attività, agenda e i riquadri scelti. */
export default function Today() {
  const { state } = useHub();
  const nav = useNav();
  const [today, setToday] = useState("");
  const [selected, setSelected] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const t = todayIso();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data locale
    setToday(t);
    setSelected(t);
  }, []);

  const base = today ? new Date(today + "T12:00:00") : new Date(0);
  const monday = addDays(base, -((base.getDay() + 6) % 7));
  const first = addDays(monday, -7 * WEEKS_BACK);
  const last = addDays(first, 7 * WEEKS - 1);
  const { byDay } = useCalendarEvents(first, last, refresh);
  const { shipments } = useShipments();

  const tasksById = useMemo(() => new Map(state.work.tasks.map((t) => [t.id, t])), [state.work.tasks]);
  const dayEvents = byDay.get(selected) ?? [];
  const dayTasks = dayEvents.filter((e) => e.kind === "attivita").map((e) => tasksById.get(e.refId!)).filter((t): t is Task => !!t);
  const otherEvents = dayEvents.filter((e) => e.kind !== "attivita");
  const overdue = state.work.tasks.filter((t) => !t.habit && t.status !== "fatta" && t.due && t.due < today && t.repeat === "no");
  const undated = state.work.tasks.filter((t) => !t.habit && t.status !== "fatta" && !t.due);
  const isToday = selected === today;
  const sel = selected ? new Date(selected + "T12:00:00") : base;
  const parcels = mergeShipments(state.parcels, shipments).filter((p) => {
    const st = effectiveStatus(p).status;
    return st === "in-consegna" || st === "ritiro";
  });
  const parcelKey = parcels.map((p) => `${p.merchant}|${effectiveStatus(p).status}`).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- dipende solo da negozio e stato
  const parcelNotes = useMemo(() => parcels.map((p) => ({ negozio: p.merchant, stato: effectiveStatus(p).status === "ritiro" ? "da ritirare" : "in consegna oggi" })), [parcelKey]);
  const actions = useTaskActions();
  const widgets = state.layout.filter((s) => s.visible && MODULES[s.id] && !MODULES[s.id].isEmpty?.(state));

  const title = !today ? "Oggi" : isToday ? "Oggi" : sel.toLocaleDateString("it-IT", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase());

  return (
    <Screen
      title={title}
      large
      right={
        <>
          <BarButton icon={Search} label="Cerca" onPress={() => nav.push("/cerca")} />
          <BarButton icon={Plus} label="Crea" onPress={() => nav.push("/cerca?crea=1")} />
        </>
      }
      onRefresh={() => setRefresh((n) => n + 1)}
    >
      {today && (
        <>
          <p className="-mt-1 px-4 pb-3 t-callout text-ios-label2 first-letter:uppercase">{sel.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          <WeekStrip first={first} today={today} selected={selected} onSelect={setSelected} byDay={byDay} />

          {isToday && parcels.length > 0 && (
            <button onClick={() => nav.push("/spedizioni")} className="press mx-4 mb-4 flex items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--ios-orange)_14%,transparent)] px-4 py-2 t-sub font-medium text-ios-orange">
              <Package size={17} />
              {parcels.length === 1 ? `${parcels[0].merchant}: ${effectiveStatus(parcels[0]).status === "ritiro" ? "pacco pronto per il ritiro" : "pacco in consegna oggi"}` : `${parcels.length} pacchi in consegna o da ritirare`}
            </button>
          )}

          <Summary day={selected} isToday={isToday} events={dayEvents} tasks={dayTasks} overdue={isToday ? overdue : []} parcels={parcelNotes} />

          {isToday && (
            <div className="reused mx-4 mb-8">
              <TopNews />
            </div>
          )}

          <Section header={isToday ? "Attività di oggi" : "Attività del giorno"} footer={isToday ? undefined : undefined}>
            {isToday && (
              <div className="p-3 pb-1">
                <DayLoad />
              </div>
            )}
            {dayTasks.map((t) => (
              <TaskCell key={t.id} task={t} />
            ))}
            <NewTaskRow due={selected} />
          </Section>

          {isToday && overdue.length > 0 && (
            <Section header={<span className="text-ios-red">Rimaste indietro</span>}>
              {overdue.map((t) => (
                <TaskCell key={t.id} task={t} extra={<button className="btn-tinted !min-h-7 !px-2.5 !text-[0.75rem]" onClick={(e) => (e.stopPropagation(), actions.move(t, today))}>Oggi</button>} />
              ))}
            </Section>
          )}

          <Section header="Agenda" footer={otherEvents.length ? undefined : "Niente in calendario."}>
            {otherEvents.map((e) => (
              <EventCell key={e.key} e={e} />
            ))}
            <Row title="Apri il calendario" tint chevron onPress={() => nav.push(`/calendario?giorno=${selected}`)} />
          </Section>

          {undated.length > 0 && (
            <Section header="Senza data">
              {undated.slice(0, 8).map((t) => (
                <TaskCell key={t.id} task={t} extra={<button className="btn-tinted !min-h-7 !px-2.5 !text-[0.75rem]" onClick={(e) => (e.stopPropagation(), actions.move(t, selected))}>{isToday ? "Oggi" : "Qui"}</button>} />
              ))}
              {undated.length > 8 && <Row title={`Altre ${undated.length - 8}`} tint chevron onPress={() => nav.push("/attivita")} />}
            </Section>
          )}

          {widgets.map((slot) => {
            const mod = MODULES[slot.id];
            return (
              <section key={slot.id} className="mb-8">
                <div className="list-header list-header-big flex items-center gap-2">
                  <mod.icon size={20} className="text-tint" /> {mod.title}
                </div>
                <div className="reused m-card p-4">
                  <mod.Component />
                </div>
              </section>
            );
          })}
          <div className="px-4">
            <button className="btn-plain w-full py-3 t-callout" onClick={() => nav.push("/impostazioni/sezione?s=riquadri")}>
              Scegli i riquadri di Oggi
            </button>
          </div>
        </>
      )}
    </Screen>
  );
}

/** Striscia dei giorni a settimane: si scorre di lato, una settimana alla volta. */
function WeekStrip({ first, today, selected, onSelect, byDay }: { first: Date; today: string; selected: string; onSelect: (d: string) => void; byDay: Map<string, CalEvent[]> }) {
  const box = useRef<HTMLDivElement>(null);
  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  useLayoutEffect(() => {
    const el = box.current;
    if (el) el.scrollLeft = el.clientWidth * WEEKS_BACK;
  }, []);
  const away = selected !== today;
  return (
    <div className="mb-4">
      <div ref={box} className="snap-x" style={{ scrollPadding: 0 }}>
        {weeks.map((w, wi) => (
          <div key={wi} className="grid w-full grid-cols-7 px-2" style={{ scrollSnapAlign: "start" }}>
            {w.map((d) => {
              const k = iso(d);
              const n = (byDay.get(k) ?? []).filter((e) => !e.done).length;
              const on = k === selected;
              const isT = k === today;
              return (
                <button key={k} onClick={() => onSelect(k)} className="flex flex-col items-center gap-1 py-1" aria-pressed={on} aria-label={d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}>
                  <span className="t-cap2 font-semibold uppercase text-ios-label2">{d.toLocaleDateString("it-IT", { weekday: "short" }).slice(0, 3)}</span>
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-[1.12rem] ${on ? (isT ? "bg-ios-red font-semibold text-white" : "bg-ios-label font-semibold text-ios-bg") : isT ? "font-semibold text-ios-red" : ""}`}
                  >
                    {d.getDate()}
                  </span>
                  <span className={`h-[5px] w-[5px] rounded-full ${n ? "bg-ios-gray" : "bg-transparent"}`} />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {away && (
        <div className="flex justify-center pt-1">
          <button
            className="btn-tinted"
            onClick={() => {
              onSelect(today);
              box.current?.scrollTo({ left: box.current.clientWidth * WEEKS_BACK, behavior: "smooth" });
            }}
          >
            Torna a oggi
          </button>
        </div>
      )}
    </div>
  );
}

const AI_CACHE = "hub:ai-giornata";
const MAX_REFRESH = 10;
interface Cached {
  day: string;
  hash: string;
  text: string;
  at?: number;
}

/** Riassunto della giornata: stessa logica dell'app web (IA gratuita a richiesta, altrimenti a regole). */
function Summary({ day, isToday, events, tasks, overdue, parcels }: { day: string; isToday: boolean; events: CalEvent[]; tasks: Task[]; overdue: Task[]; parcels: { negozio: string; stato: string }[] }) {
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
  const extra = useMemo(() => ({ spedizioni: isToday ? parcels : [], sport: ctx.sport, giochi: ctx.giochi }), [isToday, parcels, ctx.sport, ctx.giochi]);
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
      appuntamenti: events
        .filter((e) => e.kind !== "attivita" && !e.key.startsWith("w:") && !e.key.startsWith("l:") && e.source !== "Festività" && e.source !== "Sport")
        .map((e) => ({ titolo: e.title, ora: e.time || "tutto il giorno", fine: e.end || undefined, tipo: e.source, dove: e.detail?.startsWith("📍") ? e.detail.replace("📍 ", "") : undefined, fatto: e.done || undefined })),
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
      // eslint-disable-next-line react-hooks/set-state-in-effect -- cache locale
      if (c) setCache(c);
    } catch {
      /* niente cache */
    }
    return () => {
      alive = false;
    };
  }, []);

  const used = state.aiUsage?.day === todayIso() ? state.aiUsage.n : 0;
  const left = Math.max(0, MAX_REFRESH - used);
  async function generate() {
    if (left <= 0) return;
    setBusy(true);
    setErr("");
    try {
      const r = await apiFetch("/api/ai/giornata", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ day: payload }) });
      const d = (await r.json()) as { text?: string; error?: string };
      if (!r.ok || !d.text) throw new Error(d.error || "Nessuna risposta");
      const c = { day, hash, text: d.text, at: Date.now() };
      update((st) => ({ ...st, aiUsage: { day: todayIso(), n: (st.aiUsage?.day === todayIso() ? st.aiUsage.n : 0) + 1 } }));
      setCache(c);
      localStorage.setItem(AI_CACHE, JSON.stringify(c));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Errore");
    } finally {
      setBusy(false);
    }
  }
  const aiText = available && cache?.day === day ? cache.text : "";
  const text = aiText || writeDay({ isToday, events, tasks, overdue, spedizioni: extra.spedizioni, sport: extra.sport, giochi: extra.giochi, perTe: perTe.map((p) => p.testo), hour });

  return (
    <div className="m-card mb-8 p-4">
      <div className="mb-1.5 flex items-center gap-1.5 t-foot font-semibold uppercase text-ios-label2">
        <Sparkles size={14} className="text-tint" /> La tua giornata
      </div>
      <p className="selectable t-body leading-relaxed">{busy && !aiText ? "Preparo il riassunto…" : text}</p>
      {err && <p className="mt-1 t-foot text-ios-red">{err}</p>}
      {available && isToday && (
        <button className="btn-tinted mt-3" onClick={() => void generate()} disabled={busy || left <= 0}>
          {aiText ? <RefreshCw size={14} className={busy ? "animate-spin" : ""} /> : <Sparkles size={14} />}
          {busy ? "Scrivo…" : aiText ? "Riscrivi con l'IA" : "Scrivi con l'IA"}
        </button>
      )}
    </div>
  );
}
