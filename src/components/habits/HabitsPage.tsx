"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Archive, ArchiveRestore, Check, ChevronDown, Flame, Pencil, Plus, Trash2, Trophy } from "lucide-react";
import { useHub } from "@/lib/store";
import type { HubState, Task } from "@/lib/types";
import { bestStreak, dayProgress, daysLabel, doneOn, newHabit, rate, scheduled, shift, toggleDay, WEEK_ORDER, WEEKDAYS, withDays } from "@/lib/habits";
import { streak, todayIso } from "@/lib/work";

/** Idee pronte da toccare: chi apre la sezione la prima volta non deve inventarsi niente. */
const IDEAS = ["Camminata di 30 minuti", "Bere 8 bicchieri d'acqua", "Leggere 20 minuti", "Prendere le medicine", "Stretching al mattino", "Niente schermi dopo le 23"];

const setTasks = (fn: (ts: Task[]) => Task[]) => (s: HubState): HubState => ({ ...s, work: { ...s.work, tasks: fn(s.work.tasks) } });

/** Sezione Abitudini: si spuntano ogni giorno, con la serie di giorni di fila e le ultime settimane. */
export default function HabitsPage() {
  const { state, update } = useHub();
  const [today, setToday] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data locale del browser
    setToday(todayIso());
  }, []);
  const all = state.work.tasks.filter((t) => t.habit);
  const habits = all.filter((t) => !t.archived);
  const archived = all.filter((t) => t.archived);
  const [open, setOpen] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const patch = (id: string, fn: (t: Task) => Task) => update(setTasks((ts) => ts.map((t) => (t.id === id ? fn(t) : t))));
  const add = (title: string, days?: number[]) => update(setTasks((ts) => [...ts, newHabit(title, days)]));

  if (!today) return <div className="page" />;
  const { due, done } = dayProgress(habits, today);
  const pct = due.length ? Math.round((done.length / due.length) * 100) : 0;

  return (
    <div className="page flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Abitudini</h1>
          <p className="text-muted">Le piccole cose da fare ogni giorno. Spunta quando le hai fatte: l&apos;hub conta i giorni di fila.</p>
        </div>
        {due.length > 0 && (
          <div className="min-w-56" data-tour="abitudini-oggi">
            <div className="mb-1 flex justify-between text-[0.9em]">
              <span className="font-semibold">Oggi</span>
              <span className="text-muted">
                {done.length} di {due.length} {due.length === 1 ? "fatta" : "fatte"}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-hover" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Abitudini di oggi">
              <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </header>

      <NewHabit onAdd={add} existing={all.map((h) => h.title.toLowerCase())} empty={!all.length} />

      {habits.length > 0 && (
        <section className="card p-0" aria-label="Le tue abitudini">
          <div className="hidden grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-b border-line px-5 py-2 text-[0.8em] text-muted md:grid">
            <span>Abitudine</span>
            <span className="grid w-[15.5rem] grid-cols-7 text-center">
              {Array.from({ length: 7 }, (_, i) => shift(today, i - 6)).map((d) => (
                <span key={d}>{d === today ? "Oggi" : WEEKDAYS[new Date(d + "T12:00").getDay()]}</span>
              ))}
            </span>
            <span className="w-24 text-right">30 giorni</span>
          </div>
          <ul>
            {habits.map((h) => (
              <HabitRow key={h.id} h={h} today={today} open={open === h.id} onOpen={() => setOpen(open === h.id ? null : h.id)} patch={(fn) => patch(h.id, fn)} onDelete={() => update(setTasks((ts) => ts.filter((t) => t.id !== h.id)))} />
            ))}
          </ul>
        </section>
      )}

      {archived.length > 0 && (
        <section>
          <button className="flex items-center gap-1.5 text-[0.9em] text-muted hover:text-foreground" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived}>
            <ChevronDown size={16} className={showArchived ? "" : "-rotate-90"} /> Messe da parte ({archived.length})
          </button>
          {showArchived && (
            <ul className="mt-2 flex flex-col gap-1.5">
              {archived.map((h) => (
                <li key={h.id} className="card flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1 truncate">{h.title}</span>
                  <span className="text-[0.85em] text-muted">serie migliore {bestStreak(h)}</span>
                  <button className="btn py-1" onClick={() => patch(h.id, (t) => ({ ...withDays(t, t.days ?? []), archived: false, status: "da-fare", doneAt: null }))}>
                    <ArchiveRestore size={15} /> Riprendi
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function NewHabit({ onAdd, existing, empty }: { onAdd: (title: string, days?: number[]) => void; existing: string[]; empty: boolean }) {
  const [title, setTitle] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd(title.trim(), days);
    setTitle("");
    setDays([]);
  };
  const ideas = IDEAS.filter((i) => !existing.includes(i.toLowerCase()));
  return (
    <section className="card flex flex-col gap-3" data-tour="abitudini-nuova">
      <h2 className="font-semibold">{empty ? "La tua prima abitudine" : "Nuova abitudine"}</h2>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <input className="input min-w-0 flex-1 basis-64" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Es. Camminata di 30 minuti" aria-label="Nome dell'abitudine" />
        <DayPicker value={days} onChange={setDays} />
        <button className="btn btn-primary" disabled={!title.trim()}>
          <Plus size={16} /> Aggiungi
        </button>
      </form>
      {ideas.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[0.9em]">
          <span className="text-muted">Idee:</span>
          {ideas.map((i) => (
            <button key={i} type="button" className="chip" onClick={() => onAdd(i)}>
              + {i}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Giorni della settimana: nessuno scelto = ogni giorno. */
function DayPicker({ value, onChange }: { value: number[]; onChange: (d: number[]) => void }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Giorni della settimana (nessuno = ogni giorno)">
      {WEEK_ORDER.map((d) => {
        const on = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            title={on ? `Togli ${WEEKDAYS[d]}` : `Solo certi giorni: aggiungi ${WEEKDAYS[d]}`}
            onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d])}
            className={`h-9 w-9 rounded-lg text-[0.8em] font-semibold ${on ? "bg-primary text-primary-fg" : "bg-hover text-muted hover:text-foreground"}`}
          >
            {WEEKDAYS[d].slice(0, 2)}
          </button>
        );
      })}
      <span className="ml-1 text-[0.8em] text-muted">{value.length && value.length < 7 ? daysLabel({ days: value }) : "ogni giorno"}</span>
    </div>
  );
}

function HabitRow({ h, today, open, onOpen, patch, onDelete }: { h: Task; today: string; open: boolean; onOpen: () => void; patch: (fn: (t: Task) => Task) => void; onDelete: () => void }) {
  const s = streak(h, today);
  const r = rate(h, 30, today);
  const isDue = scheduled(h, today);
  const isDone = doneOn(h, today);
  const week = Array.from({ length: 7 }, (_, i) => shift(today, i - 6));
  return (
    <li className="border-b border-line last:border-0">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-5 py-3 md:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
        <button
          onClick={() => patch((t) => toggleDay(t, today))}
          aria-pressed={isDone}
          aria-label={isDone ? `Togli la spunta di oggi a ${h.title}` : `Segna ${h.title} come fatta oggi`}
          className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${isDone ? "border-primary bg-primary text-primary-fg" : isDue ? "border-line-strong hover:border-primary" : "border-dashed border-line"}`}
        >
          {isDone && <Check size={20} strokeWidth={3} />}
        </button>
        <button className="min-w-0 text-left" onClick={onOpen} aria-expanded={open}>
          <span className={`block truncate font-medium ${isDone ? "text-muted line-through decoration-1" : ""}`}>{h.title}</span>
          <span className="flex flex-wrap items-center gap-x-3 text-[0.85em] text-muted">
            <span>{isDue ? daysLabel(h) : "Oggi è un giorno libero"}</span>
            {s > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-warning">
                <Flame size={14} aria-hidden /> {s} {s === 1 ? "giorno" : "giorni"} di fila
              </span>
            )}
          </span>
        </button>
        <div className="col-span-2 grid w-[15.5rem] grid-cols-7 justify-items-center md:col-span-1">
          {week.map((d) => (
            <DayCell key={d} h={h} day={d} today={today} onToggle={() => patch((t) => toggleDay(t, d))} />
          ))}
        </div>
        <span className="hidden w-24 text-right text-[0.9em] tabular-nums md:block">{r === null ? "–" : `${r}%`}</span>
      </div>
      {open && <HabitDetail h={h} today={today} patch={patch} onDelete={onDelete} />}
    </li>
  );
}

/** Un giorno della griglia: pieno se fatta, contorno se prevista e non fatta, tratteggio se giorno libero. Si può spuntare anche dopo. */
function DayCell({ h, day, today, onToggle, size = 26 }: { h: Task; day: string; today: string; onToggle: () => void; size?: number }) {
  const done = doneOn(h, day);
  const due = scheduled(h, day);
  const future = day > today;
  const label = new Date(day + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  return (
    <button
      type="button"
      disabled={future}
      onClick={onToggle}
      title={`${label}: ${done ? "fatta" : future ? "deve ancora venire" : due ? "non fatta" : "giorno libero"}`}
      aria-label={`${label}: ${done ? "fatta" : due ? "non fatta" : "giorno libero"}`}
      aria-pressed={done}
      className={`flex items-center justify-center rounded-md transition ${done ? "bg-primary text-primary-fg" : future ? "opacity-30" : due ? "bg-hover hover:ring-2 hover:ring-primary/40" : "border border-dashed border-line"} ${day === today ? "ring-1 ring-foreground/40 ring-offset-1 ring-offset-surface" : ""}`}
      style={{ width: size, height: size }}
    >
      {done && <Check size={size * 0.55} strokeWidth={3} aria-hidden />}
    </button>
  );
}

function HabitDetail({ h, today, patch, onDelete }: { h: Task; today: string; patch: (fn: (t: Task) => Task) => void; onDelete: () => void }) {
  const [rename, setRename] = useState(false);
  const [name, setName] = useState(h.title);
  const best = useMemo(() => bestStreak(h), [h]);
  const r90 = rate(h, 90, today);
  // ultime 12 settimane: colonne = settimane, righe = lun→dom
  const todayDow = (new Date(today + "T12:00").getDay() + 6) % 7;
  const start = shift(today, -todayDow - 7 * 11);
  return (
    <div className="flex flex-col gap-4 bg-hover/40 px-5 py-4">
      <div className="flex flex-wrap gap-x-8 gap-y-2 text-[0.9em]">
        <span>
          <Flame size={15} className="mr-1 inline text-warning" aria-hidden />
          Serie attuale <strong>{streak(h, today)}</strong>
        </span>
        <span>
          <Trophy size={15} className="mr-1 inline text-warning" aria-hidden />
          Serie migliore <strong>{best}</strong>
        </span>
        <span>
          Ultimi 3 mesi <strong>{r90 === null ? "–" : `${r90}%`}</strong>
        </span>
        <span>
          Volte in tutto <strong>{h.history.length}</strong>
        </span>
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1" aria-label="Ultime 12 settimane">
        {Array.from({ length: 12 }, (_, w) => (
          <div key={w} className="flex flex-col gap-1">
            {Array.from({ length: 7 }, (_, d) => {
              const day = shift(start, w * 7 + d);
              return <DayCell key={day} h={h} day={day} today={today} size={18} onToggle={() => patch((t) => toggleDay(t, day))} />;
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[0.9em] text-muted">Giorni:</span>
        <DayPicker value={h.days ?? []} onChange={(d) => patch((t) => withDays(t, d))} />
      </div>
      <div className="flex flex-wrap gap-2">
        {rename ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) patch((t) => ({ ...t, title: name.trim() }));
              setRename(false);
            }}
          >
            <input className="input py-1" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nuovo nome" autoFocus />
            <button className="btn btn-primary py-1">Salva</button>
          </form>
        ) : (
          <button className="btn py-1" onClick={() => setRename(true)}>
            <Pencil size={15} /> Rinomina
          </button>
        )}
        <button className="btn py-1" onClick={() => patch((t) => ({ ...t, archived: true, status: "fatta", doneAt: Date.now() }))} title="Non compare più fra quelle da fare, la storia resta">
          <Archive size={15} /> Metti da parte
        </button>
        <button
          className="btn py-1 text-critical"
          onClick={() => {
            if (window.confirm(`Eliminare «${h.title}» e tutta la sua storia?`)) onDelete();
          }}
        >
          <Trash2 size={15} /> Elimina
        </button>
      </div>
    </div>
  );
}
