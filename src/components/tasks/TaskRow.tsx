"use client";

import { BellOff, Check, Flame, MapPin, Repeat as RepeatIcon, Timer } from "lucide-react";
import { focusOn } from "@/components/timer/TimerOverlay";
import { useHub } from "@/lib/store";
import { completeTask, isoInDays, PRIORITY, reopenTask, streak, tagStyle, todayIso } from "@/lib/work";
import type { Task } from "@/lib/types";
import { PeopleDots } from "@/components/people/PeoplePicker";
import { EFFORT, EFFORTS, effortOf } from "@/lib/effort";
import type { Effort } from "@/lib/types";

/** Impegno in quattro tacche (come un indicatore di carica). */
export function EffortDots({ effort }: { effort: Effort }) {
  const n = EFFORTS.findIndex((e) => e.id === effort) + 1;
  return (
    <span className="inline-flex items-center gap-1" title={`Impegno: ${EFFORT[effort].label} (${EFFORT[effort].hint})`}>
      <span className="inline-flex items-end gap-[2px]" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className="w-[3px] rounded-full" style={{ height: 4 + i * 2, background: i <= n ? "var(--accent)" : "color-mix(in srgb, var(--muted) 35%, transparent)" }} />
        ))}
      </span>
      {EFFORT[effort].label}
    </span>
  );
}

export const fmtDay = (d: string) => {
  const t = todayIso();
  const tomorrow = isoInDays(1);
  if (d === t) return "Oggi";
  if (d === tomorrow) return "Domani";
  return new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
};

/** Cerchio di spunta colorato in base alla priorità (come Woday). */
export function TaskCheck({ task, onToggle }: { task: Task; onToggle: () => void }) {
  const done = task.status === "fatta" || (task.repeat !== "no" && task.history.includes(todayIso()) && task.due !== todayIso());
  const color = PRIORITY[task.priority].color;
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="mt-0.5 flex h-[1.3em] w-[1.3em] shrink-0 items-center justify-center rounded-full border-2"
      style={{
        borderColor: done ? "var(--foreground)" : task.priority ? color : "var(--muted)",
        background: done ? "var(--foreground)" : task.priority === 3 ? `linear-gradient(90deg, ${color} 50%, transparent 50%)` : "transparent",
      }}
      aria-label={done ? `Segna da fare: ${task.title}` : `Segna come fatta: ${task.title}`}
      title={task.repeat !== "no" ? "Fatta oggi: passa alla prossima volta" : "Segna come fatta"}
    >
      {done && <Check size={12} strokeWidth={3} className="text-background" />}
    </button>
  );
}

export default function TaskRow({ task, onOpen, compact = false }: { task: Task; onOpen?: () => void; compact?: boolean }) {
  const { update } = useHub();
  const today = todayIso();
  const toggle = () =>
    update((s) => ({
      ...s,
      work: { ...s.work, tasks: s.work.tasks.map((t) => (t.id === task.id ? (t.status === "fatta" ? reopenTask(t) : completeTask(t)) : t)) },
    }));
  const overdue = task.status !== "fatta" && task.due && task.due < today;
  const subDone = task.subtasks.filter((x) => x.done).length;
  const s = task.habit ? streak(task) : 0;

  return (
    <div
      className={`group flex cursor-pointer items-start gap-3 rounded-xl px-2 py-1.5 hover:bg-hover ${compact ? "" : ""}`}
      onClick={onOpen}
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onKeyDown={(e) => e.key === "Enter" && onOpen?.()}
    >
      <TaskCheck task={task} onToggle={toggle} />
      <div className="min-w-0 flex-1">
        <div className={`truncate font-medium ${task.status === "fatta" ? "text-muted line-through" : ""}`}>{task.title}</div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.82em] text-muted">
          {task.habit && s > 0 && (
            <span className="inline-flex items-center gap-0.5 text-accent"><Flame size={13} /> {s}</span>
          )}
          {task.due && <span className={overdue ? "font-medium text-critical" : ""}>{fmtDay(task.due)}</span>}
          {task.time && <span className="font-medium text-accent">{task.time}</span>}
          {task.remind === null && <BellOff size={12} aria-label="Senza avviso" />}
          {task.location && (
            <span className="inline-flex max-w-48 items-center gap-0.5 truncate" title={task.location}>
              <MapPin size={12} className="shrink-0" /> <span className="truncate">{task.location.split(",")[0]}</span>
            </span>
          )}
          {task.repeat !== "no" && <RepeatIcon size={12} aria-label="Si ripete" />}
          {task.status !== "fatta" && <EffortDots effort={effortOf(task)} />}
          {task.subtasks.length > 0 && <span>{subDone}/{task.subtasks.length}</span>}
          <PeopleDots ids={task.people} />
          {task.tags.map((t) => (
            <span key={t} className="tag" style={tagStyle(t)}>{t}</span>
          ))}
        </div>
      </div>
      {task.status !== "fatta" && (
        <button
          className="btn-icon h-7 w-7 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            focusOn(task);
          }}
          aria-label={`Pomodoro su: ${task.title}`}
          title="Concentrati su questa attività (pomodoro)"
        >
          <Timer size={14} />
        </button>
      )}
    </div>
  );
}
