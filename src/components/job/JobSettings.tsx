"use client";

import { Plus, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { fmtHours, slotMinutes, WEEKDAYS_IT } from "@/lib/job";
import type { JobData, WorkSlot } from "@/lib/types";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // da lunedì a domenica
const PRESETS: { label: string; week: () => WorkSlot[][] }[] = [
  { label: "Lun–Ven 9–13 / 14–18", week: () => [0, 1, 2, 3, 4, 5, 6].map((d) => (d >= 1 && d <= 5 ? [{ start: "09:00", end: "13:00" }, { start: "14:00", end: "18:00" }] : [])) },
  { label: "Lun–Ven 8–14", week: () => [0, 1, 2, 3, 4, 5, 6].map((d) => (d >= 1 && d <= 5 ? [{ start: "08:00", end: "14:00" }] : [])) },
  { label: "Lun–Sab 8–13", week: () => [0, 1, 2, 3, 4, 5, 6].map((d) => (d >= 1 && d <= 6 ? [{ start: "08:00", end: "13:00" }] : [])) },
  { label: "Part-time Lun–Ven 9–13", week: () => [0, 1, 2, 3, 4, 5, 6].map((d) => (d >= 1 && d <= 5 ? [{ start: "09:00", end: "13:00" }] : [])) },
];

/** Impostazioni › Lavoro: orario settimanale, opzioni calendario, ferie e permessi. Tutto spento finché non si attiva. */
export default function JobSettings() {
  const { state, update } = useHub();
  const job = state.job;
  const set = (p: Partial<JobData>) => update((s) => ({ ...s, job: { ...s.job, ...p } }));
  const setDay = (d: number, slots: WorkSlot[]) => set({ week: job.week.map((w, i) => (i === d ? slots : w)) });
  const weekMin = job.week.reduce((t, w) => t + slotMinutes(w), 0);

  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" className="h-5 w-5" checked={job.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        Uso l&apos;hub anche per il lavoro
      </label>
      {!job.enabled ? (
        <p className="text-[0.92em] text-muted">Spento: niente orari di lavoro nel calendario e niente sezione «Ferie e permessi» nel menu.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[200px_1fr]">
            <label htmlFor="job-name">Nome</label>
            <input id="job-name" className="input" value={job.name} onChange={(e) => set({ name: e.target.value })} placeholder="Es. Lavoro, Ufficio, Studio" />
            <label htmlFor="job-loc">Luogo di lavoro</label>
            <input id="job-loc" className="input" value={job.location} onChange={(e) => set({ location: e.target.value })} placeholder="Facoltativo: indirizzo dell'ufficio" />
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">Orario settimanale</h3>
              <span className="text-[0.88em] text-muted">· {fmtHours(weekMin)} a settimana</span>
              <span className="flex-1" />
              {PRESETS.map((p) => (
                <button key={p.label} className="chip" onClick={() => set({ week: p.week() })}>{p.label}</button>
              ))}
            </div>
            <ul className="flex flex-col gap-1.5">
              {ORDER.map((d) => {
                const slots = job.week[d] ?? [];
                return (
                  <li key={d} className="flex flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2">
                    <label className="flex w-32 items-center gap-2">
                      <input type="checkbox" checked={slots.length > 0} onChange={(e) => setDay(d, e.target.checked ? [{ start: "09:00", end: "18:00" }] : [])} />
                      {WEEKDAYS_IT[d]}
                    </label>
                    {slots.length === 0 ? (
                      <span className="text-muted">Libero</span>
                    ) : (
                      slots.map((s, i) => (
                        <span key={i} className="flex items-center gap-1">
                          <input type="time" className="input w-28 py-1" value={s.start} onChange={(e) => setDay(d, slots.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} aria-label={`${WEEKDAYS_IT[d]}: inizio fascia ${i + 1}`} />
                          –
                          <input type="time" className="input w-28 py-1" value={s.end} onChange={(e) => setDay(d, slots.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} aria-label={`${WEEKDAYS_IT[d]}: fine fascia ${i + 1}`} />
                          {slots.length > 1 && (
                            <button className="btn-icon h-7 w-7" onClick={() => setDay(d, slots.filter((_, j) => j !== i))} aria-label="Togli fascia"><X size={14} /></button>
                          )}
                        </span>
                      ))
                    )}
                    {slots.length > 0 && slots.length < 3 && (
                      <button className="btn py-0.5 text-[0.85em]" onClick={() => setDay(d, [...slots, { start: "14:00", end: "18:00" }])}><Plus size={14} /> fascia</button>
                    )}
                    {slots.length > 0 && <span className="ml-auto text-[0.85em] text-muted">{fmtHours(slotMinutes(slots))}</span>}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={job.showInCalendar} onChange={(e) => set({ showInCalendar: e.target.checked })} />
              Mostra gli orari di lavoro nel calendario
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={job.syncShifts} onChange={(e) => set({ syncShifts: e.target.checked })} disabled={!job.showInCalendar} />
              Copia anche gli orari su Google Calendar / Apple Calendario (ferie e permessi vanno sempre)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={job.holidays} onChange={(e) => set({ holidays: e.target.checked })} />
              Festività nazionali italiane non lavorative
            </label>
            {job.holidays && (
              <label className="flex flex-wrap items-center gap-2 pl-6">
                Santo patrono (giorno e mese):
                <input
                  type="date"
                  className="input w-44 py-1"
                  value={job.patron ? `2026-${job.patron}` : ""}
                  onChange={(e) => set({ patron: e.target.value ? e.target.value.slice(5) : "" })}
                  aria-label="Santo patrono"
                />
                {job.patron && <button className="btn py-0.5" onClick={() => set({ patron: "" })}>Togli</button>}
              </label>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={job.leaves} onChange={(e) => set({ leaves: e.target.checked })} />
              Sezione «Ferie e permessi» (con i giorni rimasti)
            </label>
          </div>

          {job.leaves && (
            <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[260px_1fr]">
              <label htmlFor="ferie">Giorni di ferie all&apos;anno</label>
              <input id="ferie" type="number" min={0} className="input w-28" value={job.allowance.ferieDays} onChange={(e) => set({ allowance: { ...job.allowance, ferieDays: Number(e.target.value) || 0 } })} />
              <label htmlFor="perm">Ore di permesso (ROL/ex festività) all&apos;anno</label>
              <input id="perm" type="number" min={0} className="input w-28" value={job.allowance.permessoHours} onChange={(e) => set({ allowance: { ...job.allowance, permessoHours: Number(e.target.value) || 0 } })} />
              <label htmlFor="carryf">Ferie residue dall&apos;anno scorso (giorni)</label>
              <input id="carryf" type="number" min={0} className="input w-28" value={job.allowance.carryFerie} onChange={(e) => set({ allowance: { ...job.allowance, carryFerie: Number(e.target.value) || 0 } })} />
              <label htmlFor="carryp">Permessi residui dall&apos;anno scorso (ore)</label>
              <input id="carryp" type="number" min={0} className="input w-28" value={job.allowance.carryPermesso} onChange={(e) => set({ allowance: { ...job.allowance, carryPermesso: Number(e.target.value) || 0 } })} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
