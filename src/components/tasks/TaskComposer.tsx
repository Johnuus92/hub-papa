"use client";

import { useState, type FormEvent } from "react";
import { Bell, Calendar, Clock, Plus, SlidersHorizontal, Tag, Users, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { newTask, parseWhen, remindFromSelect, TASK_REMIND, tagStyle } from "@/lib/work";
import PlaceInput from "@/components/places/PlaceInput";
import PeoplePicker from "@/components/people/PeoplePicker";
import type { Task } from "@/lib/types";

interface Extra {
  due: string;
  time: string;
  remind: string;
  location: string;
  geo?: { lat: number; lon: number };
  tags: string[];
  people: string[];
}

/**
 * Inserimento di un'attività: si scrive il titolo (anche «domani alle 10») e, se serve,
 * si aprono i dettagli per data, ora, avviso, luogo, etichette e persone.
 */
export default function TaskComposer({ due, placeholder }: { due: string | null; placeholder: string }) {
  const { state, update } = useHub();
  const blank = (): Extra => ({ due: due ?? "", time: "", remind: "", location: "", tags: [], people: [] });
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [x, setX] = useState<Extra>(blank);
  const [tag, setTag] = useState("");
  const [round, setRound] = useState(0); // azzera il campo luogo dopo ogni inserimento
  const [lastDue, setLastDue] = useState(due);
  // cambiando giorno nella striscia, la data proposta segue il giorno scelto
  if (lastDue !== due) {
    setLastDue(due);
    setX((v) => ({ ...v, due: due ?? "" }));
  }
  const set = (p: Partial<Extra>) => setX((v) => ({ ...v, ...p }));
  const allTags = [...new Set(state.work.tasks.flatMap((t) => t.tags))].filter((t) => !x.tags.includes(t));

  const addTag = () => {
    const v = tag.trim().replace(/^#/, "");
    if (v && !x.tags.includes(v)) set({ tags: [...x.tags, v] });
    setTag("");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const w = parseWhen(text);
    const pending = tag.trim().replace(/^#/, "");
    const tags = pending && !x.tags.includes(pending) ? [...x.tags, pending] : x.tags;
    const p: Partial<Task> & { title: string } = {
      title: w.rest || text.trim(),
      due: w.date ?? (x.due || null),
      time: w.time || x.time,
      tags,
      ...(x.people.length ? { people: x.people } : {}),
      ...(x.location.trim() ? { location: x.location.trim(), ...(x.geo ? { geo: x.geo } : {}) } : {}),
    };
    const r = remindFromSelect(x.remind);
    if (r !== undefined) p.remind = r;
    update((s) => ({ ...s, work: { ...s.work, tasks: [newTask(p), ...s.work.tasks] } }));
    setText("");
    setTag("");
    setX(blank());
    setRound((n) => n + 1);
    setOpen(false); // creata: i dettagli si richiudono
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const filled = [x.time, x.remind, x.location, x.tags.length, x.people.length, x.due && x.due !== (due ?? "")].filter(Boolean).length;

  return (
    <form onSubmit={submit} className={`mt-1 flex flex-col gap-2 rounded-xl ${open ? "border border-line p-2" : ""}`}>
      <div className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-hover focus-within:bg-hover">
        <Plus size={16} className="text-muted" />
        <input className="min-w-0 flex-1 bg-transparent py-1 outline-none" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} aria-label={placeholder} />
        <button
          type="button"
          className={`btn-icon h-8 w-8 ${open || filled ? "text-primary" : "text-muted"}`}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? "Nascondi i dettagli" : "Data, ora, avviso, luogo, etichette e persone"}
          title="Data, ora, avviso, luogo, etichette e persone"
        >
          <SlidersHorizontal size={16} />
        </button>
        {(open || text.trim()) && <button className="btn btn-primary py-1 text-[0.9em]">Aggiungi</button>}
      </div>

      {open && (
        <div className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-2 gap-y-2 px-1 text-[0.95em]">
          <Calendar size={16} className="justify-self-center text-muted" aria-hidden />
          <div className="flex flex-wrap gap-2">
            <input type="date" className="input min-w-36 flex-1 py-1" value={x.due} onChange={(e) => set({ due: e.target.value })} aria-label="Data" />
            <div className="flex items-center gap-1">
              <Clock size={15} className="text-muted" aria-hidden />
              <input type="time" className="input w-28 py-1" value={x.time} onChange={(e) => set({ time: e.target.value })} aria-label="Ora" />
            </div>
          </div>

          <Bell size={16} className="justify-self-center text-muted" aria-hidden />
          <select className="input py-1" value={x.remind} onChange={(e) => set({ remind: e.target.value })} aria-label="Avviso">
            {TASK_REMIND.map(([v, l]) => (
              <option key={v} value={v} disabled={!x.time && ["5", "15", "30", "60", "120"].includes(v)}>
                {l}
              </option>
            ))}
          </select>

          <span aria-hidden />
          <PlaceInput key={round} map={false} value={{ location: x.location, geo: x.geo }} onChange={(v) => set({ location: v.location, geo: v.geo })} />

          <Tag size={16} className="justify-self-center text-muted" aria-hidden />
          <div className="flex flex-wrap items-center gap-1">
            {x.tags.map((t) => (
              <button type="button" key={t} className="tag" style={tagStyle(t)} onClick={() => set({ tags: x.tags.filter((y) => y !== t) })} title="Togli">
                {t} <X size={11} className="inline" />
              </button>
            ))}
            <input
              className="input w-36 py-0.5 text-[0.9em]"
              list="composer-tags"
              placeholder="+ etichetta"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTag();
                }
              }}
              onBlur={addTag}
              aria-label="Etichetta"
            />
            <datalist id="composer-tags">{allTags.map((t) => <option key={t} value={t} />)}</datalist>
          </div>

          <Users size={16} className="justify-self-center text-muted" aria-hidden />
          <PeoplePicker value={x.people} onChange={(people) => set({ people })} label="Con chi" />
        </div>
      )}
    </form>
  );
}
