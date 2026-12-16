"use client";

import { useState } from "react";
import { Bell, CalendarDays, Clock, Flag, Flame, Gauge, MapPin, Plus, Repeat, Tag, Timer, Trash2, Users, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { PRIORITY, remindFromSelect, remindToSelect, streak, TASK_REMIND, todayIso } from "@/lib/work";
import { EFFORTS, effortOf, fmtMin } from "@/lib/effort";
import { REPEATS } from "@/components/notifications/DeadlineForm";
import { focusOn } from "@/components/timer/TimerOverlay";
import PlaceInput from "@/components/places/PlaceInput";
import PeoplePicker from "@/components/people/PeoplePicker";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { AutoTextarea, DateRow, Empty, Row, Section, Segmented, SelectRow, ToggleRow } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import { confirm, prompt } from "@m/ui/overlays";

/** Dettagli di un'attività, come la scheda «Dettagli» di Promemoria. Ogni modifica si salva subito. */
export default function TaskDetail({ route }: { route: Route }) {
  const { state, update } = useHub();
  const nav = useNav();
  const id = route.query.id;
  const task = state.work.tasks.find((t) => t.id === id);
  const [sub, setSub] = useState("");
  if (!task)
    return (
      <Screen title="Attività">
        <Empty title="Attività non trovata" text="Forse è stata eliminata." />
      </Screen>
    );
  const patch = (p: Partial<Task>) => update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) } }));
  const remove = async () => {
    if (!(await confirm({ title: "Eliminare l'attività?", message: task.title, ok: "Elimina", destructive: true }))) return;
    nav.pop();
    setTimeout(() => update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.filter((t) => t.id !== id) } })), 450);
  };
  const s = task.habit ? streak(task) : 0;

  return (
    <Screen title="Dettagli">
      <Section>
        <div className="row">
          <AutoTextarea value={task.title} onChange={(v) => patch({ title: v.replace(/\n/g, " ") })} minRows={1} className="t-title3" />
        </div>
        <div className="row">
          <AutoTextarea value={task.note} onChange={(v) => patch({ note: v })} placeholder="Note" minRows={2} className="t-callout" />
        </div>
      </Section>

      <Section>
        <ToggleRow icon={CalendarDays} iconBg="#ff3b30" title="Data" subtitle={task.due ? new Date(task.due + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }) : undefined} checked={!!task.due} onChange={(v) => patch({ due: v ? todayIso() : null })} />
        {task.due && <DateRow label="Giorno" value={task.due} onChange={(v) => patch({ due: v || null })} />}
        <ToggleRow icon={Clock} iconBg="#007aff" title="Ora" subtitle={task.time || undefined} checked={!!task.time} onChange={(v) => patch({ time: v ? "09:00" : "", due: task.due ?? todayIso() })} />
        {task.time && <DateRow label="Alle" type="time" value={task.time} onChange={(v) => patch({ time: v })} />}
        <SelectRow
          icon={Bell}
          iconBg="#ff9500"
          label="Avviso"
          value={remindToSelect(task.remind)}
          onChange={(v) => patch({ remind: remindFromSelect(v), notified: false })}
          options={TASK_REMIND.filter(([v]) => task.time || !["5", "15", "30", "60", "120"].includes(v)).map(([v, l]) => ({ value: v, label: l }))}
        />
        <SelectRow
          icon={Repeat}
          iconBg="#8e8e93"
          label="Ripeti"
          value={task.repeat}
          onChange={(v) => patch({ repeat: v as Task["repeat"], due: task.due ?? todayIso() })}
          options={[{ value: "no", label: "Mai" }, { value: "giornaliera", label: "Ogni giorno" }, ...REPEATS.filter(([v]) => v !== "no").map(([v, l]) => ({ value: v as string, label: l }))]}
        />
        <ToggleRow icon={Flame} iconBg="#ff9500" title="Abitudine" subtitle={task.habit ? (s ? `${s} giorni di fila` : "Conta i giorni di fila") : "Conta i giorni di fila"} checked={task.habit} onChange={(v) => patch({ habit: v, repeat: v && task.repeat === "no" ? "giornaliera" : task.repeat, due: task.due ?? todayIso() })} />
      </Section>

      <Section header="Stato">
        <div className="p-2">
          <Segmented<TaskStatus>
            value={task.status}
            onChange={(v) => patch({ status: v, doneAt: v === "fatta" ? Date.now() : null })}
            options={[
              { value: "da-fare", label: "Da fare" },
              { value: "in-corso", label: "In corso" },
              { value: "fatta", label: "Fatta" },
            ]}
          />
        </div>
      </Section>

      <Section>
        <SelectRow<string> icon={Flag} iconBg="#ff3b30" label="Priorità" value={String(task.priority)} onChange={(v) => patch({ priority: Number(v) as Priority })} options={([0, 1, 2, 3] as Priority[]).map((p) => ({ value: String(p), label: PRIORITY[p].label }))} />
        <SelectRow<string> icon={Gauge} iconBg="#5856d6" label="Impegno" value={effortOf(task)} onChange={(v) => patch({ effort: v as Task["effort"] })} options={EFFORTS.map((e) => ({ value: e.id, label: `${e.label} (${e.hint})` }))} />
        <Row icon={Timer} iconBg="#ff3b30" title="Concentrati ora (pomodoro)" subtitle={(task.focusMin ?? 0) > 0 ? `${fmtMin(task.focusMin!)} finora` : undefined} chevron onPress={() => (focusOn(task), nav.push("/strumenti/timer"))} />
      </Section>

      <Section header={<span className="inline-flex items-center gap-1"><MapPin size={13} /> Luogo</span>}>
        <div className="reused p-3">
          <PlaceInput key={task.id} value={{ location: task.location ?? "", geo: task.geo }} onChange={(v) => patch({ location: v.location || undefined, geo: v.geo })} />
        </div>
      </Section>

      <Section header={<span className="inline-flex items-center gap-1"><Users size={13} /> Con chi</span>} footer="Le persone taggate la vedono nel loro calendario.">
        <div className="reused p-3">
          <PeoplePicker value={task.people ?? []} onChange={(people) => patch({ people })} />
        </div>
      </Section>

      <Section header={<span className="inline-flex items-center gap-1"><Tag size={13} /> Etichette</span>}>
        <div className="flex flex-wrap gap-2 p-3">
          {task.tags.map((t) => (
            <button key={t} className="flex items-center gap-1 rounded-full bg-ios-fill px-3 py-1 t-sub" onClick={() => patch({ tags: task.tags.filter((x) => x !== t) })}>
              #{t} <X size={13} />
            </button>
          ))}
          <button
            className="btn-tinted"
            onClick={async () => {
              const v = (await prompt({ title: "Nuova etichetta", placeholder: "Es. casa" }))?.trim();
              if (v && !task.tags.includes(v)) patch({ tags: [...task.tags, v] });
            }}
          >
            <Plus size={14} /> Etichetta
          </button>
        </div>
      </Section>

      <Section header="Sottoattività">
        {task.subtasks.map((st) => (
          <div key={st.id} className="row">
            <button onClick={() => patch({ subtasks: task.subtasks.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x)) })} className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px]" style={{ borderColor: st.done ? "var(--ios-tint)" : "var(--ios-label3)", background: st.done ? "var(--ios-tint)" : "transparent" }} aria-label={st.done ? "Segna da fare" : "Segna fatta"}>
              {st.done && <span className="h-2 w-2 rounded-full bg-white" />}
            </button>
            <span className={`flex-1 ${st.done ? "text-ios-label2 line-through" : ""}`}>{st.title}</span>
            <button onClick={() => patch({ subtasks: task.subtasks.filter((x) => x.id !== st.id) })} className="text-ios-label3" aria-label={`Togli ${st.title}`}>
              <X size={18} />
            </button>
          </div>
        ))}
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!sub.trim()) return;
            patch({ subtasks: [...task.subtasks, { id: newId(), title: sub.trim(), done: false }] });
            setSub("");
          }}
        >
          <Plus size={20} className="text-tint" />
          <input className="ios-field flex-1" enterKeyHint="done" placeholder="Aggiungi sottoattività" value={sub} onChange={(e) => setSub(e.target.value)} />
        </form>
      </Section>

      <Section>
        <Row title="Elimina attività" destructive icon={Trash2} iconBg="#ff3b30" onPress={() => void remove()} />
      </Section>
    </Screen>
  );
}
