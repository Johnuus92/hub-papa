"use client";

import { ArrowRight, BellOff, CalendarDays, Check, Flag, Flame, MapPin, Repeat as RepeatIcon, Timer, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { completeTask, isoInDays, PRIORITY, reopenTask, streak, todayIso } from "@/lib/work";
import { fmtDay } from "@/components/tasks/TaskRow";
import { focusOn } from "@/components/timer/TimerOverlay";
import type { Priority, Task } from "@/lib/types";
import { SwipeRow, contextMenu, confirm, toast } from "@m/ui/overlays";
import { useLongPress } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import { useRef } from "react";

/** Azioni sulle attività, condivise da Oggi e Attività. */
export function useTaskActions() {
  const { update } = useHub();
  const set = (id: string, f: (t: Task) => Task) => update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.map((t) => (t.id === id ? f(t) : t)) } }));
  return {
    toggle: (task: Task) => set(task.id, (t) => (t.status === "fatta" ? reopenTask(t) : completeTask(t))),
    move: (task: Task, due: string | null) => set(task.id, (t) => ({ ...t, due, notified: false })),
    priority: (task: Task, p: Priority) => set(task.id, (t) => ({ ...t, priority: p })),
    remove: async (task: Task) => {
      if (!(await confirm({ title: "Eliminare l'attività?", message: task.title, ok: "Elimina", destructive: true }))) return;
      update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.filter((t) => t.id !== task.id) } }));
    },
  };
}

/** Riga di un'attività in stile Promemoria: cerchio da toccare, scorrimento per spostare o eliminare. */
export default function TaskCell({ task, extra }: { task: Task; extra?: React.ReactNode }) {
  const nav = useNav();
  const a = useTaskActions();
  const today = todayIso();
  const done = task.status === "fatta" || (task.repeat !== "no" && task.history.includes(today) && task.due !== today);
  const color = task.priority ? PRIORITY[task.priority].color : "var(--ios-label3)";
  const overdue = task.status !== "fatta" && task.due && task.due < today;
  const s = task.habit ? streak(task) : 0;
  const subDone = task.subtasks.filter((x) => x.done).length;
  const ref = useRef<HTMLDivElement>(null);
  const menu = () =>
    contextMenu(ref.current, [
      { label: done ? "Segna da fare" : "Segna come fatta", icon: Check, onPress: () => a.toggle(task) },
      { label: "Fai oggi", icon: CalendarDays, onPress: () => (a.move(task, today), toast("Spostata a oggi", CalendarDays)) },
      { label: "Domani", icon: ArrowRight, onPress: () => (a.move(task, isoInDays(1)), toast("Spostata a domani", ArrowRight)) },
      { label: "Pomodoro su questa", icon: Timer, onPress: () => (focusOn(task), nav.push("/strumenti/timer")) },
      { label: task.priority === 3 ? "Togli priorità alta" : "Priorità alta", icon: Flag, onPress: () => a.priority(task, task.priority === 3 ? 0 : 3) },
      { label: "Elimina", icon: Trash2, destructive: true, onPress: () => void a.remove(task) },
    ]);
  const lp = useLongPress(menu);

  return (
    <SwipeRow
      left={[{ label: done ? "Da fare" : "Fatta", color: "#34c759", icon: Check, onPress: () => a.toggle(task) }]}
      right={[
        { label: "Elimina", color: "var(--ios-red)", icon: Trash2, onPress: () => void a.remove(task) },
        { label: task.due === today ? "Domani" : "Oggi", color: "var(--ios-orange)", icon: CalendarDays, onPress: () => a.move(task, task.due === today ? isoInDays(1) : today) },
      ]}
    >
      <div ref={ref} className="row row-tap !items-start" style={{ ["--sep-inset" as string]: "3.25rem" }} onClick={lp.wrap(() => nav.push(`/attivita/dettaglio?id=${task.id}`))} {...lp.handlers}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            a.toggle(task);
            if (!done) navigator.vibrate?.(8);
          }}
          className="-my-1 -ml-1 flex h-9 w-9 shrink-0 items-center justify-center"
          aria-label={done ? `Segna da fare: ${task.title}` : `Segna come fatta: ${task.title}`}
        >
          <span
            className="flex h-[22px] w-[22px] items-center justify-center rounded-full border-[1.5px] transition-colors"
            style={{ borderColor: done ? "var(--ios-tint)" : color, background: done ? "var(--ios-tint)" : "transparent" }}
          >
            {done && <Check size={14} strokeWidth={3.2} className="text-white" />}
          </span>
        </button>
        <div className="min-w-0 flex-1 pt-[1px]">
          <div className={`${done ? "text-ios-label2" : ""} line-clamp-2`}>
            {task.priority > 0 && !done && <span style={{ color }} className="mr-1 font-semibold">{"!".repeat(task.priority)}</span>}
            {task.title}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 t-sub text-ios-label2">
            {task.habit && s > 0 && (
              <span className="inline-flex items-center gap-0.5 text-ios-orange">
                <Flame size={13} /> {s}
              </span>
            )}
            {task.due && <span className={overdue ? "text-ios-red" : ""}>{fmtDay(task.due)}</span>}
            {task.time && <span>{task.time}</span>}
            {task.remind === null && <BellOff size={12} aria-label="Senza avviso" />}
            {task.repeat !== "no" && <RepeatIcon size={12} aria-label="Si ripete" />}
            {task.location && (
              <span className="inline-flex max-w-40 items-center gap-0.5 truncate">
                <MapPin size={12} className="shrink-0" /> <span className="truncate">{task.location.split(",")[0]}</span>
              </span>
            )}
            {task.subtasks.length > 0 && (
              <span>
                {subDone}/{task.subtasks.length}
              </span>
            )}
            {task.tags.map((t) => (
              <span key={t} className="text-ios-blue">
                #{t}
              </span>
            ))}
          </div>
        </div>
        {extra}
      </div>
    </SwipeRow>
  );
}
