"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Trash2, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { parseIso } from "@/lib/agenda";
import { searchPlaces } from "@/lib/places";
import type { Deadline, Repeat } from "@/lib/types";
import PeoplePicker from "@/components/people/PeoplePicker";
import PlaceInput from "@/components/places/PlaceInput";
import { REMINDS, REPEATS } from "@/components/notifications/DeadlineForm";

const KINDS: [Deadline["kind"], string][] = [["promemoria", "Evento / promemoria"], ["pagamento", "Pagamento"], ["incasso", "Incasso"]];

/**
 * Dettaglio di un evento dell'hub: ogni modifica si salva subito.
 * Si apre dal calendario e subito dopo averlo creato dalla barra «Cerca o crea».
 */
export default function EventDetail({ id, day, onClose }: { id: string; day?: string | null; onClose: () => void }) {
  const { state, update } = useHub();
  const ev = state.notifications.deadlines.find((d) => d.id === id);
  const [confirm, setConfirm] = useState(false);
  const geocoded = useRef(false);

  const patch = (p: Partial<Deadline>) =>
    update((s) => ({ ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.map((d) => (d.id === id ? { ...d, ...p } : d)) } }));

  // luogo scritto nella barra senza coordinate: cerchiamo l'indirizzo una volta per mostrare la mappa
  useEffect(() => {
    if (!ev?.location || ev.geo || geocoded.current) return;
    geocoded.current = true;
    searchPlaces(ev.location)
      .then((r) => r[0] && patch({ geo: { lat: r[0].lat, lon: r[0].lon } }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una sola ricerca per evento
  }, [ev?.location, ev?.geo]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !(e.target as HTMLElement)?.closest?.("input,textarea,select") && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const remove = (only?: string) => {
    update((s) => {
      const d = s.notifications.deadlines.find((x) => x.id === id);
      if (only)
        return { ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.map((x) => (x.id === id ? { ...x, skip: [...(x.skip ?? []), only] } : x)) } };
      return {
        ...s,
        notifications: {
          ...s.notifications,
          deadlines: s.notifications.deadlines.filter((x) => x.id !== id),
          presetsRemoved: d?.preset ? [...s.notifications.presetsRemoved, d.preset] : s.notifications.presetsRemoved,
        },
      };
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-[var(--overlay-backdrop)] px-4 py-[6vh]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Dettaglio evento" className="w-full max-w-xl rounded-2xl bg-background text-foreground shadow-[var(--shadow-popover)]" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <CalendarDays size={18} className="text-accent" />
          <span className="flex-1 font-semibold">{ev ? "Evento" : "Evento non trovato"}</span>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-hover" aria-label="Chiudi">
            <X size={18} />
          </button>
        </div>

        {!ev ? (
          <p className="p-4 text-muted">Questo evento è stato eliminato oppure non esiste più.</p>
        ) : (
          <div className="flex flex-col gap-4 p-4">
            <input
              className="w-full bg-transparent text-[1.35em] font-semibold outline-none placeholder:text-muted"
              value={ev.title}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder="Titolo"
              aria-label="Titolo"
              autoFocus
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Inizio">
                <div className="flex gap-2">
                  <input type="date" className="input min-w-0 flex-1" value={ev.date} onChange={(e) => e.target.value && patch({ date: e.target.value, ...(ev.endDate && ev.endDate < e.target.value ? { endDate: undefined } : {}) })} aria-label="Data di inizio" />
                  <input type="time" className="input w-28" value={ev.time} onChange={(e) => patch({ time: e.target.value })} aria-label="Ora di inizio" />
                </div>
              </Field>
              <Field label="Fine">
                <div className="flex gap-2">
                  <input type="date" className="input min-w-0 flex-1" value={ev.endDate ?? ev.date} min={ev.date} onChange={(e) => patch({ endDate: e.target.value && e.target.value > ev.date ? e.target.value : undefined })} aria-label="Data di fine" />
                  <input type="time" className="input w-28" value={ev.endTime ?? ""} onChange={(e) => patch({ endTime: e.target.value || undefined })} aria-label="Ora di fine" />
                </div>
              </Field>
            </div>
            {!ev.time && <p className="-mt-2 text-[0.85em] text-muted">Senza orario è un evento di tutto il giorno.</p>}

            <Field label="Luogo">
              <PlaceInput value={{ location: ev.location ?? "", geo: ev.geo }} onChange={(v) => patch({ location: v.location || undefined, geo: v.geo })} />
            </Field>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Tipo">
                <select className="input" value={ev.kind} onChange={(e) => patch({ kind: e.target.value as Deadline["kind"] })}>
                  {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="Si ripete">
                <select className="input" value={ev.repeat} onChange={(e) => patch({ repeat: e.target.value as Repeat })}>
                  {REPEATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="Avviso">
                <select className="input" value={ev.remindDays} onChange={(e) => patch({ remindDays: Number(e.target.value) })}>
                  {REMINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
            </div>

            <Field label="Note">
              <textarea className="input min-h-20" value={ev.note} onChange={(e) => patch({ note: e.target.value })} placeholder="Dettagli, cosa portare, numeri utili…" />
            </Field>

            <PeoplePicker value={ev.people ?? []} onChange={(people) => patch({ people })} title="Con chi (lo vedranno nel loro calendario)" />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              {!confirm ? (
                <button className="btn text-red-600" onClick={() => setConfirm(true)}>
                  <Trash2 size={16} /> Elimina evento
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Conferma eliminazione">
                  <span className="text-[0.9em]">Eliminare «{ev.title || "evento"}»?</span>
                  {ev.repeat !== "no" && day && (
                    <button className="btn" onClick={() => remove(day)}>Solo il {parseIso(day).toLocaleDateString("it-IT", { day: "numeric", month: "long" })}</button>
                  )}
                  <button className="btn bg-red-600 text-white hover:brightness-110" onClick={() => remove()}>{ev.repeat !== "no" ? "Tutte le ripetizioni" : "Sì, elimina"}</button>
                  <button className="btn" onClick={() => setConfirm(false)}>Annulla</button>
                </div>
              )}
              <button className="btn btn-primary" onClick={onClose}>Fatto</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[0.85em] font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}
