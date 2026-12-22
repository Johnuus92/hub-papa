"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCheck, Flame, Timer, Zap } from "lucide-react";
import { useHub } from "@/lib/store";
import Link from "next/link";
import { activeHabits, doneOn, scheduled, shift } from "@/lib/habits";
import { activity, addDays, fmtH, isoDay, monday, streakDays, verdict, weekTotals } from "@/lib/insights";

const WD = ["L", "M", "M", "G", "V", "S", "D"];
const WEEKS = 18;

/** «Andamento»: com'è andata la settimana, con la frase in evidenza, i numeri, le ore migliori e la griglia della costanza. */
export default function InsightsPage() {
  const { state } = useHub();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data locale del browser
    setNow(new Date());
  }, []);

  const data = useMemo(() => activity(state), [state]);
  if (!now) return <div className="page" />;

  const start = monday(now);
  const cur = weekTotals(data.days, start);
  const prev = weekTotals(data.days, addDays(start, -7));
  const streak = streakDays(data.days, now);
  const v = verdict(cur, prev, streak);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i);
    const s = data.days.get(isoDay(d));
    return { d, done: s?.done ?? 0, focus: s?.focus ?? 0, future: d > now };
  });
  const maxWeek = Math.max(1, ...week.map((w) => w.done));
  const maxHour = Math.max(0.001, ...data.hours);
  const peak = data.hours.indexOf(Math.max(...data.hours));
  const effortWeek = week.reduce((n, w) => n + (data.effortDone.get(isoDay(w.d)) ?? 0), 0);

  // griglia: colonne = settimane (dalla più vecchia), righe = giorni lun→dom
  const gridStart = addDays(start, -7 * (WEEKS - 1));
  const cells = Array.from({ length: WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = addDays(gridStart, w * 7 + d);
      const s = data.days.get(isoDay(day));
      const score = (s?.done ?? 0) + (s?.focus ?? 0) / 25;
      return { day, score, s, future: day > now };
    }),
  );
  const maxCell = Math.max(1, ...cells.flat().map((c) => c.score));

  return (
    <div className="page flex flex-col gap-5">
      <header>
        <h1 className="page-title">Andamento</h1>
        <p className="text-muted">Settimana dal {start.toLocaleDateString("it-IT", { day: "numeric", month: "long" })}: attività fatte e tempo di concentrazione col pomodoro.</p>
      </header>

      <section className="card insight-hero relative overflow-hidden">
        <p className="text-[0.8em] font-semibold uppercase tracking-[0.18em] text-muted">Il verdetto della settimana</p>
        <h2 className="mt-2 font-serif text-[2.2em] leading-tight tracking-tight">{v.title}</h2>
        <p className="mt-2 max-w-3xl text-[1.05em]">{v.line}</p>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat Icon={CheckCheck} label="Completate" value={String(cur.done)} sub={prev.done ? `${prev.done} la scorsa settimana` : "questa settimana"} />
        <Stat Icon={Timer} label="Concentrazione" value={fmtH(cur.focus)} sub={Math.round(cur.focus / 25) === 1 ? "1 pomodoro" : `${Math.round(cur.focus / 25)} pomodori`} />
        <Stat Icon={Flame} label="Giorni di fila" value={String(streak)} sub={streak === 1 ? "giorno" : "giorni con qualcosa di fatto"} />
        <Stat Icon={Zap} label="Impegno svolto" value={fmtH(effortWeek)} sub="stimato dalle attività" />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 font-semibold">Giorno per giorno</h2>
          <div className="flex h-40 items-end gap-3" role="img" aria-label={`Attività completate: ${week.map((w) => `${w.d.toLocaleDateString("it-IT", { weekday: "long" })} ${w.done}`).join(", ")}`}>
            {week.map((w, i) => (
              <div key={i} className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${w.d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric" })}: ${w.done} fatte${w.focus ? `, ${fmtH(w.focus)} di concentrazione` : ""}`}>
                <span className="text-[0.8em] tabular-nums text-muted opacity-0 transition-opacity group-hover:opacity-100">{w.done}</span>
                <span
                  className="bar-grow w-full max-w-10 rounded-t-[4px]"
                  style={{ height: `${(w.done / maxWeek) * 100}%`, minHeight: w.done ? 4 : 2, background: w.done ? "var(--accent)" : "color-mix(in srgb, var(--muted) 25%, transparent)", animationDelay: `${i * 50}ms` }}
                />
                <span className={`text-[0.8em] ${isoDay(w.d) === isoDay(now) ? "font-bold" : "text-muted"}`}>{WD[i]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 className="mb-1 font-semibold">Le tue ore migliori</h2>
          <p className="mb-3 text-[0.9em] text-muted">{data.hours.some((h) => h > 0) ? `Rendi di più verso le ${peak}:00.` : "Servono ancora un po' di attività completate."}</p>
          <div className="flex h-28 items-end gap-[3px]" role="img" aria-label="Attività e concentrazione per ora del giorno">
            {data.hours.map((h, i) => (
              <span
                key={i}
                className="bar-grow flex-1 rounded-t-[3px]"
                title={`${i}:00–${i + 1}:00`}
                style={{ height: `${(h / maxHour) * 100}%`, minHeight: 2, background: i === peak && h > 0 ? "var(--accent)" : "color-mix(in srgb, var(--accent) 35%, transparent)", animationDelay: `${i * 15}ms` }}
              />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[0.75em] text-muted">
            <span>0</span><span>6</span><span>12</span><span>18</span><span>24</span>
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="mb-1 font-semibold">Costanza</h2>
        <p className="mb-3 text-[0.9em] text-muted">Ultime {WEEKS} settimane: più il quadratino è pieno, più hai fatto quel giorno.</p>
        <div className="flex gap-3 overflow-x-auto">
          <div className="grid grid-rows-7 gap-[4px] text-[0.72em] text-muted">
            {WD.map((d, i) => <span key={i} className="flex h-[14px] items-center">{i % 2 ? "" : d}</span>)}
          </div>
          <div className="grid grid-flow-col grid-rows-7 gap-[4px]">
            {cells.flat().map((c, i) => (
              <span
                key={i}
                className="cell-pop h-[14px] w-[14px] rounded-[4px]"
                title={`${c.day.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}: ${c.s?.done ?? 0} fatte${c.s?.focus ? `, ${fmtH(c.s.focus)} di concentrazione` : ""}`}
                style={{
                  background: c.future ? "transparent" : c.score ? `color-mix(in srgb, var(--accent) ${25 + Math.round((c.score / maxCell) * 75)}%, transparent)` : "color-mix(in srgb, var(--muted) 18%, transparent)",
                  border: c.future ? "1px dashed color-mix(in srgb, var(--muted) 30%, transparent)" : undefined,
                  animationDelay: `${Math.floor(i / 7) * 18}ms`,
                }}
              />
            ))}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 text-[0.78em] text-muted">
          Meno
          {[0, 0.25, 0.5, 0.75, 1].map((x) => (
            <span key={x} className="h-[12px] w-[12px] rounded-[3px]" style={{ background: x ? `color-mix(in srgb, var(--accent) ${25 + x * 75}%, transparent)` : "color-mix(in srgb, var(--muted) 18%, transparent)" }} />
          ))}
          Di più
        </div>
      </section>

      <HabitsWeek start={isoDay(start)} today={isoDay(now)} />
    </div>
  );
}

function Stat({ Icon, label, value, sub }: { Icon: typeof Timer; label: string; value: string; sub: string }) {
  return (
    <div className="card flex flex-col gap-1">
      <span className="flex items-center gap-2 text-[0.85em] text-muted"><Icon size={15} /> {label}</span>
      <span className="text-[1.9em] font-semibold leading-tight tabular-nums">{value}</span>
      <span className="text-[0.82em] text-muted">{sub}</span>
    </div>
  );
}

/** Abitudini nella settimana in corso: una riga per abitudine, un quadratino per giorno. */
function HabitsWeek({ start, today }: { start: string; today: string }) {
  const { state } = useHub();
  const habits = activeHabits(state);
  if (!habits.length) return null;
  const days = Array.from({ length: 7 }, (_, i) => shift(start, i));
  return (
    <section className="card flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Abitudini della settimana</h2>
        <Link href="/abitudini" className="text-[0.9em] text-muted hover:text-foreground">Apri Abitudini</Link>
      </div>
      <ul className="flex flex-col gap-2">
        {habits.map((h) => {
          const planned = days.filter((d) => d <= today && scheduled(h, d));
          const n = planned.filter((d) => doneOn(h, d)).length;
          return (
            <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto_3.5rem] items-center gap-3">
              <span className="truncate">{h.title}</span>
              <span className="flex gap-1">
                {days.map((d, i) => (
                  <span
                    key={d}
                    title={`${WD[i]} ${d.slice(8)}: ${doneOn(h, d) ? "fatta" : d > today ? "deve ancora venire" : scheduled(h, d) ? "non fatta" : "giorno libero"}`}
                    className={`h-4 w-4 rounded-[4px] ${doneOn(h, d) ? "bg-primary" : d > today ? "bg-hover opacity-40" : scheduled(h, d) ? "bg-hover" : "border border-dashed border-line"}`}
                  />
                ))}
              </span>
              <span className="text-right text-[0.9em] tabular-nums text-muted">
                {n}/{planned.length}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
