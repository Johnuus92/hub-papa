"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Flame } from "lucide-react";
import { useHub } from "@/lib/store";
import { activeHabits, dayProgress, doneOn, toggleDay } from "@/lib/habits";
import { streak, todayIso } from "@/lib/work";

/** Riquadro: le abitudini di oggi da spuntare, con la serie di giorni di fila. */
export default function Abitudini() {
  const { state, update } = useHub();
  const [today, setToday] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data locale del browser
    setToday(todayIso());
  }, []);
  if (!today) return null;
  const { due, done } = dayProgress(activeHabits(state), today);
  const toggle = (id: string) => update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.map((t) => (t.id === id ? toggleDay(t, today) : t)) } }));
  return (
    <div className="flex flex-col gap-2">
      {due.length === 0 ? (
        <p className="text-muted">Oggi non ci sono abitudini da fare.</p>
      ) : (
        <>
          <p className="text-[0.9em] text-muted">{done.length === due.length ? "Tutte fatte oggi, complimenti." : `${done.length} di ${due.length} fatte oggi`}</p>
          <ul className="flex flex-col gap-1">
            {due.map((h) => {
              const on = doneOn(h, today);
              const s = streak(h, today);
              return (
                <li key={h.id}>
                  <button onClick={() => toggle(h.id)} aria-pressed={on} className="flex w-full items-center gap-3 rounded-lg px-1 py-1.5 text-left hover:bg-hover">
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-primary bg-primary text-primary-fg" : "border-line-strong"}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                    <span className={`min-w-0 flex-1 truncate ${on ? "text-muted line-through decoration-1" : ""}`}>{h.title}</span>
                    {s > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[0.85em] font-medium text-warning">
                        <Flame size={13} aria-hidden /> {s}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Link href="/abitudini" className="btn self-start">Tutte le abitudini</Link>
    </div>
  );
}
