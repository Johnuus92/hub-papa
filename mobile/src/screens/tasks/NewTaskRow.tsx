"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useHub } from "@/lib/store";
import { newTask } from "@/lib/work";
import { parseQuick } from "@/lib/quick";

/** «Nuova attività» in fondo a una lista: si scrive direttamente, con data e ora capite dal testo («domani alle 10»). */
export default function NewTaskRow({ due, tags, placeholder = "Nuova attività" }: { due?: string | null; tags?: string[]; placeholder?: string }) {
  const { update } = useHub();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const add = () => {
    const raw = text.trim();
    if (!raw) return setEditing(false);
    const p = parseQuick(raw);
    const t = newTask({ title: p.title || raw, due: p.date ?? due ?? null, time: p.time, ...(p.place ? { location: p.place } : {}), ...(tags?.length ? { tags } : {}) });
    update((s) => ({ ...s, work: { ...s.work, tasks: [t, ...s.work.tasks] } }));
    setText("");
    setTimeout(() => input.current?.focus(), 0);
  };
  if (!editing)
    return (
      <button className="row row-tap text-tint" onClick={() => setEditing(true)} style={{ ["--sep-inset" as string]: "3.25rem" }}>
        <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-tint text-white">
          <Plus size={16} strokeWidth={3} />
        </span>
        <span>{placeholder}</span>
      </button>
    );
  return (
    <form
      className="row"
      style={{ ["--sep-inset" as string]: "3.25rem" }}
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <span className="h-[22px] w-[22px] rounded-full border-[1.5px] border-ios-label3" />
      <input ref={input} autoFocus enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => (text.trim() ? add() : setEditing(false))} placeholder="Es. chiamare il dentista domani alle 10" className="ios-field flex-1" />
    </form>
  );
}
