"use client";

import { useMemo, useState } from "react";
import { ChevronRight, CircleCheck, Search } from "lucide-react";
import { useHub } from "@/lib/store";
import { isoInDays, todayIso } from "@/lib/work";
import type { Task, TaskStatus } from "@/lib/types";
import Screen from "@m/ui/Screen";
import { BarButton, Empty, Section, Segmented } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import TaskCell from "./TaskCell";
import NewTaskRow from "./NewTaskRow";

/** Attività: per data (come Promemoria) oppure per stato (da fare, in corso, fatte), con filtro per etichetta. */
export default function Tasks() {
  const { state } = useHub();
  const nav = useNav();
  const [view, setView] = useState<"data" | "stato">("data");
  const [status, setStatus] = useState<TaskStatus>("da-fare");
  const [tag, setTag] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const today = todayIso();
  const week = isoInDays(7);

  const tasks = state.work.tasks.filter((t) => !t.habit && !t.archived && (!tag || t.tags.includes(tag)));
  const tags = useMemo(() => [...new Set(state.work.tasks.flatMap((t) => t.tags))].sort(), [state.work.tasks]);
  const open = tasks.filter((t) => t.status !== "fatta");
  const byDue = (a: Task, b: Task) => ((a.due ?? "9") + a.time).localeCompare((b.due ?? "9") + b.time) || b.priority - a.priority;
  const groups: [string, Task[], string?][] = [
    ["Scadute", open.filter((t) => !t.habit && t.due && t.due < today).sort(byDue), "var(--ios-red)"],
    ["Oggi", open.filter((t) => t.due === today || (t.habit && t.due && t.due <= today)).sort(byDue), "var(--ios-tint)"],
    ["Prossimi 7 giorni", open.filter((t) => t.due && t.due > today && t.due <= week).sort(byDue)],
    ["Più avanti", open.filter((t) => t.due && t.due > week).sort(byDue)],
    ["Senza data", open.filter((t) => !t.due).sort((a, b) => b.priority - a.priority || b.createdAt - a.createdAt)],
  ];
  const doneList = tasks.filter((t) => t.status === "fatta").sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  const byStatus = status === "fatta" ? doneList.slice(0, 60) : tasks.filter((t) => t.status === status).sort(byDue);

  return (
    <Screen
      title="Attività"
      large
      right={<BarButton icon={Search} label="Cerca" onPress={() => nav.push("/cerca")} />}
      header={
        <div className="flex flex-col gap-3">
          <p className="-mt-2 t-callout text-ios-label2">{open.length} da fare</p>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "data", label: "Per data" },
              { value: "stato", label: "Per stato" },
            ]}
          />
        </div>
      }
    >
      {tags.length > 0 && (
        <div className="snap-x mb-4 gap-2 px-4">
          {[null, ...tags].map((t) => (
            <button key={t ?? "tutte"} onClick={() => setTag(t)} className={`rounded-full px-3.5 py-1.5 t-sub font-medium ${tag === t ? "bg-ios-label text-ios-bg" : "bg-ios-cell"}`}>
              {t ? `#${t}` : "Tutte"}
            </button>
          ))}
        </div>
      )}

      {view === "data" ? (
        <>
          <Section>
            <NewTaskRow tags={tag ? [tag] : undefined} placeholder="Nuova attività" />
          </Section>
          {tasks.length === 0 && !tag && <Empty icon={CircleCheck} title="Nessuna attività" text="Scrivi qui sopra, per esempio «pagare il bollo venerdì»." />}
          {groups.map(([title, list, color]) =>
            list.length === 0 ? null : (
              <Section key={title} header={<span style={{ color }}>{title} · {list.length}</span>}>
                {list.map((t) => (
                  <TaskCell key={t.id} task={t} />
                ))}
              </Section>
            ),
          )}
          {doneList.length > 0 && (
            <Section>
              <button className="row row-tap" onClick={() => setShowDone(!showDone)}>
                <span className="flex-1">Fatte</span>
                <span className="text-ios-label2">{doneList.length}</span>
                <ChevronRight size={18} className={`text-ios-label3 transition-transform ${showDone ? "rotate-90" : ""}`} />
              </button>
              {showDone && doneList.slice(0, 50).map((t) => <TaskCell key={t.id} task={t} />)}
            </Section>
          )}
        </>
      ) : (
        <>
          <div className="mb-4 px-4">
            <Segmented
              value={status}
              onChange={setStatus}
              options={[
                { value: "da-fare", label: `Da fare ${tasks.filter((t) => t.status === "da-fare").length}` },
                { value: "in-corso", label: `In corso ${tasks.filter((t) => t.status === "in-corso").length}` },
                { value: "fatta", label: `Fatte ${doneList.length}` },
              ]}
            />
          </div>
          <Section footer="Per cambiare lo stato apri l'attività, oppure tienila premuta.">
            {byStatus.map((t) => (
              <TaskCell key={t.id} task={t} />
            ))}
          </Section>
          {byStatus.length === 0 && <Empty title="Niente qui" />}
        </>
      )}
    </Screen>
  );
}
