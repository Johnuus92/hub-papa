"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState, type DragEvent, type FormEvent } from "react";
import { Columns3, ListTodo, Plus } from "lucide-react";
import { useHub } from "@/lib/store";
import { isoInDays, newTask, parseWhen, tagStyle, todayIso } from "@/lib/work";
import type { Task, TaskStatus } from "@/lib/types";
import TaskRow from "./TaskRow";
import TaskDetail from "./TaskDetail";

const COLUMNS: [TaskStatus, string][] = [["da-fare", "Da fare"], ["in-corso", "In corso"], ["fatta", "Fatte"]];

/** Attività: vista a lista (per data) o a colonne, con pannello di dettaglio. */
export default function TasksPage() {
  const { state, update } = useHub();
  const params = useSearchParams();
  const [view, setView] = useState<"lista" | "colonne">("lista");
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const [tag, setTag] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [showDone, setShowDone] = useState(false);
  const today = todayIso();
  const week = isoInDays(7);

  const tasks = state.work.tasks.filter((t) => !t.habit && !t.archived && (!tag || t.tags.includes(tag)));
  const tags = useMemo(() => [...new Set(state.work.tasks.flatMap((t) => t.tags))].sort(), [state.work.tasks]);
  const open = tasks.filter((t) => t.status !== "fatta");
  const byDue = (a: Task, b: Task) => ((a.due ?? "9") + a.time).localeCompare((b.due ?? "9") + b.time) || b.priority - a.priority;
  const groups: [string, Task[]][] = [
    ["Scadute", open.filter((t) => !t.habit && t.due && t.due < today).sort(byDue)],
    ["Oggi", open.filter((t) => t.due === today || (t.habit && t.due && t.due <= today)).sort(byDue)],
    ["Prossimi 7 giorni", open.filter((t) => t.due && t.due > today && t.due <= week).sort(byDue)],
    ["Più avanti", open.filter((t) => t.due && t.due > week).sort(byDue)],
    ["Senza data", open.filter((t) => !t.due).sort((a, b) => b.priority - a.priority || b.createdAt - a.createdAt)],
  ];
  const doneList = tasks.filter((t) => t.status === "fatta").sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));

  function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const w = parseWhen(text);
    const t = newTask({ title: w.rest || text.trim(), due: w.date, time: w.time, tags: tag ? [tag] : [] });
    update((s) => ({ ...s, work: { ...s.work, tasks: [t, ...s.work.tasks] } }));
    setText("");
  }

  const setStatus = (id: string, status: TaskStatus) =>
    update((s) => ({ ...s, work: { ...s.work, tasks: s.work.tasks.map((t) => (t.id === id ? { ...t, status, doneAt: status === "fatta" ? Date.now() : null } : t)) } }));

  return (
    <div className="page">
      <div className={`grid gap-6 ${openId ? "xl:grid-cols-[1fr_420px]" : ""}`}>
        <div className="flex min-w-0 flex-col gap-5">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="page-title">Attività</h1>
              <p className="text-muted">{open.length} da fare</p>
            </div>
            <div className="flex gap-1 rounded-full bg-hover p-1" data-tour="vista-attivita">
              <button className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${view === "lista" ? "bg-background font-semibold shadow-sm" : ""}`} onClick={() => setView("lista")}><ListTodo size={16} /> Lista</button>
              <button className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${view === "colonne" ? "bg-background font-semibold shadow-sm" : ""}`} onClick={() => setView("colonne")}><Columns3 size={16} /> Colonne</button>
            </div>
          </header>

          <form onSubmit={add} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
            <Plus size={18} className="text-muted" />
            <input
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
              placeholder="Nuova attività… (es. «pagare il bollo venerdì» o «chiamare il medico domani 9:30»)"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Nuova attività"
            />
            {text && <button className="btn btn-primary py-1">Aggiungi</button>}
          </form>

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button className={`chip ${!tag ? "chip-active" : ""}`} onClick={() => setTag(null)}>Tutte</button>
              {tags.map((t) => (
                <button key={t} className={`chip ${tag === t ? "chip-active" : ""}`} onClick={() => setTag(tag === t ? null : t)}>
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: tagStyle(t).color }} />{t}
                </button>
              ))}
            </div>
          )}

          {view === "lista" ? (
            <div className="flex flex-col gap-5">
              {tasks.length === 0 && !tag && <p className="text-muted">Nessuna attività. Scrivine una qui sopra, oppure premi Ctrl+K da qualsiasi pagina.</p>}
              {groups.map(([title, list]) =>
                list.length === 0 ? null : (
                  <section key={title}>
                    <h2 className={`mb-1 text-[0.9em] font-semibold ${title === "Scadute" ? "text-critical" : title === "Oggi" ? "text-accent" : "text-muted"}`}>{title}</h2>
                    <ul className="flex flex-col">
                      {list.map((t) => <li key={t.id}><TaskRow task={t} onOpen={() => setOpenId(t.id)} /></li>)}
                    </ul>
                  </section>
                ),
              )}
              {doneList.length > 0 && (
                <section>
                  <button className="mb-1 text-[0.9em] font-semibold text-muted" onClick={() => setShowDone(!showDone)}>
                    {showDone ? "▾" : "▸"} Fatte ({doneList.length})
                  </button>
                  {showDone && (
                    <ul className="flex flex-col">
                      {doneList.slice(0, 50).map((t) => <li key={t.id}><TaskRow task={t} onOpen={() => setOpenId(t.id)} /></li>)}
                    </ul>
                  )}
                </section>
              )}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {COLUMNS.map(([status, label]) => {
                const list = (status === "fatta" ? doneList.slice(0, 30) : tasks.filter((t) => t.status === status).sort(byDue));
                return (
                  <section
                    key={status}
                    className="flex min-h-64 flex-col gap-2 rounded-2xl bg-surface p-3"
                    onDragOver={(e: DragEvent) => e.preventDefault()}
                    onDrop={(e: DragEvent) => {
                      const id = e.dataTransfer.getData("text/plain");
                      if (id) setStatus(id, status);
                    }}
                  >
                    <h2 className="px-2 font-semibold">{label} <span className="font-normal text-muted">{list.length}</span></h2>
                    {list.map((t) => (
                      <div
                        key={t.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                        className="rounded-xl bg-background shadow-sm"
                      >
                        <TaskRow task={t} onOpen={() => setOpenId(t.id)} />
                      </div>
                    ))}
                    {list.length === 0 && <p className="px-2 text-[0.9em] text-muted">Trascina qui un&apos;attività</p>}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {openId && (
          <div className="xl:sticky xl:top-4 xl:h-[calc(100vh-7rem)]">
            <TaskDetail id={openId} onClose={() => setOpenId(null)} />
          </div>
        )}
      </div>
    </div>
  );
}
