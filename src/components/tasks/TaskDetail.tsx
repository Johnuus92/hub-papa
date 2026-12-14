"use client";

import { useState } from "react";
import { Plus, Timer, Trash2, X } from "lucide-react";
import { EFFORTS, effortOf, fmtMin } from "@/lib/effort";
import { focusOn } from "@/components/timer/TimerOverlay";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { PRIORITY, remindFromSelect, remindToSelect, TASK_REMIND, tagStyle, todayIso } from "@/lib/work";
import PlaceInput from "@/components/places/PlaceInput";
import { REPEATS } from "@/components/notifications/DeadlineForm";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import PeoplePicker from "@/components/people/PeoplePicker";

/** Pannello laterale per modificare un'attività. */
export default function TaskDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, update } = useHub();
  const task = state.work.tasks.find((t) => t.id === id);
  const [sub, setSub] = useState("");
  const [tag, setTag] = useState("");
  if (!task) return null;

  const patch = (p: Partial<Task>) => update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) } }));
  const remove = () => {
    update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.filter((t) => t.id !== id) } }));
    onClose();
  };
  const allTags = [...new Set(state.work.tasks.flatMap((t) => t.tags))].filter((t) => !task.tags.includes(t));

  return (
    <aside className="flex h-full flex-col gap-4 overflow-y-auto rounded-2xl bg-surface p-5" aria-label="Dettagli attività">
      <div className="flex items-start gap-2">
        <input
          className="min-w-0 flex-1 bg-transparent text-[1.3em] font-bold tracking-tight outline-none"
          value={task.title}
          onChange={(e) => patch({ title: e.target.value })}
          aria-label="Titolo"
        />
        <button className="btn-icon" onClick={onClose} aria-label="Chiudi"><X size={16} /></button>
      </div>

      <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 text-[0.95em]">
        <span className="text-muted">Stato</span>
        <div className="flex flex-wrap gap-1">
          {([["da-fare", "Da fare"], ["in-corso", "In corso"], ["fatta", "Fatta"]] as [TaskStatus, string][]).map(([v, l]) => (
            <button key={v} className={`chip py-0.5 ${task.status === v ? "chip-active" : ""}`} onClick={() => patch({ status: v, doneAt: v === "fatta" ? Date.now() : null })}>{l}</button>
          ))}
        </div>
        <span className="text-muted">Priorità</span>
        <div className="flex flex-wrap gap-1">
          {([0, 1, 2, 3] as Priority[]).map((p) => (
            <button key={p} className={`chip flex items-center gap-1.5 py-0.5 ${task.priority === p ? "chip-active" : ""}`} onClick={() => patch({ priority: p })}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: PRIORITY[p].color }} />
              {PRIORITY[p].label}
            </button>
          ))}
        </div>
        <span className="text-muted">Impegno</span>
        <div className="flex flex-wrap items-center gap-1">
          {EFFORTS.map((e) => (
            <button key={e.id} className={`chip py-0.5 ${effortOf(task) === e.id ? "chip-active" : ""}`} onClick={() => patch({ effort: e.id })} title={e.hint}>
              {e.label}
            </button>
          ))}
          {!task.effort && <span className="text-[0.8em] text-muted">stimato</span>}
        </div>
        <span className="text-muted">Pomodoro</span>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn py-1" onClick={() => focusOn(task)}>
            <Timer size={15} /> Concentrati ora
          </button>
          {(task.focusMin ?? 0) > 0 && <span className="text-[0.9em] text-muted">{fmtMin(task.focusMin!)} finora</span>}
        </div>
        <span className="text-muted">Data</span>
        <div className="flex min-w-0 flex-wrap gap-2">
          <input type="date" className="input min-w-36 flex-1 py-1" value={task.due ?? ""} onChange={(e) => patch({ due: e.target.value || null })} aria-label="Data" />
          <input type="time" className="input w-28 shrink-0 py-1" value={task.time} onChange={(e) => patch({ time: e.target.value })} aria-label="Ora" />
        </div>
        <span className="text-muted">Avviso</span>
        <select className="input min-w-0 py-1" value={remindToSelect(task.remind)} onChange={(e) => patch({ remind: remindFromSelect(e.target.value), notified: false })} aria-label="Avviso">
          {TASK_REMIND.map(([v, l]) => <option key={v} value={v} disabled={!task.time && ["5", "15", "30", "60", "120"].includes(v)}>{l}</option>)}
        </select>
        <span className="self-start pt-1.5 text-muted">Luogo</span>
        <PlaceInput key={task.id} value={{ location: task.location ?? "", geo: task.geo }} onChange={(v) => patch({ location: v.location || undefined, geo: v.geo })} />
        <span className="text-muted">Ripeti</span>
        <select className="input min-w-0 py-1" value={task.repeat} onChange={(e) => patch({ repeat: e.target.value as Task["repeat"], due: task.due ?? todayIso() })} aria-label="Ripetizione">
          <option value="no">Mai</option>
          <option value="giornaliera">Ogni giorno</option>
          {REPEATS.filter(([v]) => v !== "no").map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <span className="text-muted">Abitudine</span>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-4 w-4" checked={task.habit} onChange={(e) => patch({ habit: e.target.checked, repeat: e.target.checked && task.repeat === "no" ? "giornaliera" : task.repeat, due: task.due ?? todayIso() })} />
          <span className="text-[0.9em] text-muted">conta i giorni di fila</span>
        </label>
        <span className="text-muted">Con chi</span>
        <PeoplePicker value={task.people ?? []} onChange={(people) => patch({ people })} />
        <span className="text-muted">Etichette</span>
        <div className="flex flex-wrap items-center gap-1">
          {task.tags.map((t) => (
            <button key={t} className="tag" style={tagStyle(t)} onClick={() => patch({ tags: task.tags.filter((x) => x !== t) })} title="Togli">{t} ✕</button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = tag.trim();
              if (v && !task.tags.includes(v)) patch({ tags: [...task.tags, v] });
              setTag("");
            }}
          >
            <input className="input w-28 py-0.5 text-[0.9em]" list="tags-esistenti" placeholder="+ etichetta" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Nuova etichetta" />
            <datalist id="tags-esistenti">{allTags.map((t) => <option key={t} value={t} />)}</datalist>
          </form>
        </div>
      </div>

      <div>
        <h3 className="mb-1 font-semibold">Sottoattività</h3>
        <ul className="flex flex-col">
          {task.subtasks.map((st) => (
            <li key={st.id} className="group flex items-center gap-2 py-1">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={st.done}
                onChange={(e) => patch({ subtasks: task.subtasks.map((x) => (x.id === st.id ? { ...x, done: e.target.checked } : x)) })}
              />
              <span className={`flex-1 ${st.done ? "text-muted line-through" : ""}`}>{st.title}</span>
              <button className="opacity-0 group-hover:opacity-100" onClick={() => patch({ subtasks: task.subtasks.filter((x) => x.id !== st.id) })} aria-label={`Togli ${st.title}`}>
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-1 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!sub.trim()) return;
            patch({ subtasks: [...task.subtasks, { id: newId(), title: sub.trim(), done: false }] });
            setSub("");
          }}
        >
          <Plus size={16} className="text-muted" />
          <input className="min-w-0 flex-1 bg-transparent py-1 outline-none placeholder:text-muted" placeholder="Aggiungi sottoattività" value={sub} onChange={(e) => setSub(e.target.value)} aria-label="Nuova sottoattività" />
        </form>
      </div>

      <div className="flex flex-1 flex-col">
        <h3 className="mb-1 font-semibold">Note</h3>
        <textarea className="input min-h-32 flex-1 resize-y" value={task.note} onChange={(e) => patch({ note: e.target.value })} placeholder="Dettagli, numeri di telefono, link…" aria-label="Note" />
      </div>

      <button className="btn self-start text-critical" onClick={remove}><Trash2 size={15} /> Elimina attività</button>
    </aside>
  );
}
