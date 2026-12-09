"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import type { Reminder } from "@/lib/types";

function formatDue(due: string) {
  const d = new Date(due);
  return d.toLocaleString("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function sortReminders(a: Reminder, b: Reminder) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (!a.due) return 1;
  if (!b.due) return -1;
  return a.due.localeCompare(b.due);
}

export default function Promemoria() {
  const { state, update } = useHub();
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [now, setNow] = useState(() => Date.now());

  // Controlla le scadenze ogni 30 secondi e invia una notifica del browser
  useEffect(() => {
    const check = () => {
      const t = Date.now();
      setNow(t);
      const expired = state.reminders.filter(
        (r) => !r.done && !r.notified && r.due && new Date(r.due).getTime() <= t,
      );
      if (expired.length === 0) return;
      if ("Notification" in window && Notification.permission === "granted") {
        for (const r of expired) new Notification("Promemoria", { body: r.text });
      }
      const ids = new Set(expired.map((r) => r.id));
      update((s) => ({
        ...s,
        reminders: s.reminders.map((r) => (ids.has(r.id) ? { ...r, notified: true } : r)),
      }));
    };
    check();
    const timer = setInterval(check, 30_000);
    return () => clearInterval(timer);
  }, [state.reminders, update]);

  function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
    update((s) => ({
      ...s,
      reminders: [...s.reminders, { id: newId(), text: text.trim(), due: due || null, done: false }],
    }));
    setText("");
    setDue("");
  }

  const toggle = (id: string) =>
    update((s) => ({
      ...s,
      reminders: s.reminders.map((r) => (r.id === id ? { ...r, done: !r.done } : r)),
    }));
  const remove = (id: string) =>
    update((s) => ({ ...s, reminders: s.reminders.filter((r) => r.id !== id) }));
  const clearDone = () =>
    update((s) => ({ ...s, reminders: s.reminders.filter((r) => !r.done) }));

  const list = [...state.reminders].sort(sortReminders);

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={add} className="flex flex-col gap-2">
        <input className="input" placeholder="Es. Controllare cedola BTP" value={text} onChange={(e) => setText(e.target.value)} aria-label="Testo del promemoria" />
        <div className="flex gap-2">
          <input type="datetime-local" className="input flex-1" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Data e ora (facoltativa)" />
          <button type="submit" className="btn btn-primary">Aggiungi</button>
        </div>
      </form>

      {list.length === 0 ? (
        <p className="text-muted">Nessun promemoria.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {list.map((r) => {
            const late = !r.done && r.due && new Date(r.due).getTime() <= now;
            return (
              <li key={r.id} className="flex items-start gap-3 py-2">
                <input type="checkbox" checked={r.done} onChange={() => toggle(r.id)} className="mt-1 h-5 w-5" aria-label={`Fatto: ${r.text}`} />
                <div className="flex-1">
                  <div className={r.done ? "text-muted line-through" : ""}>{r.text}</div>
                  {r.due && (
                    <div className={`text-[0.85em] ${late ? "font-semibold text-red-700" : "text-muted"}`}>
                      {late ? "Scaduto: " : ""}{formatDue(r.due)}
                    </div>
                  )}
                </div>
                <button className="btn-icon" onClick={() => remove(r.id)} aria-label={`Elimina ${r.text}`}>✕</button>
              </li>
            );
          })}
        </ul>
      )}
      {list.some((r) => r.done) && (
        <button className="btn self-start" onClick={clearDone}>Togli i completati</button>
      )}
    </div>
  );
}
