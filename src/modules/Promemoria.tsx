"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newTask, parseWhen, todayIso } from "@/lib/work";
import TaskRow from "@/components/tasks/TaskRow";

/** Riquadro: attività di oggi e scadute, con inserimento veloce. */
export default function Promemoria() {
  const { state, update } = useHub();
  const [text, setText] = useState("");
  const today = todayIso();
  const list = state.work.tasks
    .filter((t) => !t.habit && t.status !== "fatta" && (!t.due || t.due <= today))
    .sort((a, b) => ((a.due ?? "9") + a.time).localeCompare((b.due ?? "9") + b.time) || b.priority - a.priority)
    .slice(0, 8);

  function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const w = parseWhen(text);
    update((s) => ({ ...s, work: { ...s.work, tasks: [newTask({ title: w.rest || text.trim(), due: w.date, time: w.time }), ...s.work.tasks] } }));
    setText("");
  }

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={add}>
        <input className="input w-full" placeholder="Nuova attività, es. «medico domani 9:30»" value={text} onChange={(e) => setText(e.target.value)} aria-label="Nuova attività" />
      </form>
      {list.length === 0 ? <p className="text-muted">Niente da fare per oggi.</p> : list.map((t) => <TaskRow key={t.id} task={t} />)}
      <Link href="/attivita" className="btn self-start">Tutte le attività</Link>
    </div>
  );
}
