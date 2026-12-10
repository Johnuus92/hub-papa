"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { todayIso } from "@/lib/budget";
import { balance, fmtHours, isoOf, LEAVE, slotMinutes, toggleLeaveDay, workDays } from "@/lib/job";
import type { LeaveEntry, LeaveType } from "@/lib/types";

const WD = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const fmt = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });

/** Ferie e permessi: saldo dell'anno, calendario del mese con i giorni di lavoro, inserimento rapido. */
export default function LeavePage() {
  const { state, update } = useHub();
  const job = state.job;
  const today = todayIso();
  const [month, setMonth] = useState(today.slice(0, 7));
  const year = Number(month.slice(0, 4));
  const b = useMemo(() => balance(job, year), [job, year]);

  const first = new Date(month + "-01T12:00:00");
  const start = new Date(first.getTime() - ((first.getDay() + 6) % 7) * 86400000);
  const end = new Date(start.getTime() + 41 * 86400000);
  const days = useMemo(() => workDays(job, isoOf(start), isoOf(end)), [job, month]); // eslint-disable-line react-hooks/exhaustive-deps -- dipende dal mese

  const [type, setType] = useState<LeaveType>("ferie");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState("");
  const [hours, setHours] = useState({ start: "", end: "" });
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const hourly = type === "permesso" || type === "straordinario";

  const shift = (n: number) => {
    const d = new Date(first.getFullYear(), first.getMonth() + n, 1, 12);
    setMonth(isoOf(d).slice(0, 7));
  };

  function add(e: FormEvent) {
    e.preventDefault();
    if (!from) return;
    if (type === "straordinario" && !(hours.start && hours.end)) return setMsg("Per lo straordinario indica le ore.");
    const entry: LeaveEntry = {
      id: newId(),
      type,
      date: from,
      ...(to && to > from ? { endDate: to } : {}),
      ...(hourly && hours.start && hours.end ? { start: hours.start, end: hours.end } : {}),
      note: note.trim(),
    };
    update((s) => ({ ...s, job: { ...s.job, entries: [...s.job.entries, entry].sort((a, c) => a.date.localeCompare(c.date)) } }));
    setMsg(`${LEAVE[type].label} aggiunto: ${fmt(from)}${entry.endDate ? ` → ${fmt(entry.endDate)}` : ""}. Lo trovi anche nel calendario.`);
    setNote("");
    setTo("");
  }
  // clic su un giorno: imposta o toglie il tipo scelto; con Maiusc imposta tutto il periodo dall'ultimo giorno cliccato
  const [last, setLast] = useState<string | null>(null);
  const clickDay = (date: string, shiftKey: boolean) => {
    const range: string[] = [];
    if (shiftKey && last && last !== date) {
      const [a, z] = last < date ? [last, date] : [date, last];
      for (let d = new Date(a + "T12:00:00"); isoOf(d) <= z; d = new Date(d.getTime() + 86400000)) range.push(isoOf(d));
    }
    update((s) => {
      let entries = s.job.entries;
      if (range.length) {
        // solo i giorni lavorativi del periodo (o tutti, se nessuno lo è)
        const work = workDays(s.job, range[0], range[range.length - 1]).filter((x) => slotMinutes(x.planned) > 0 && !x.holiday).map((x) => x.date);
        for (const d of work.length ? work : range) entries = toggleLeaveDay(entries, d, type, newId, "set");
      } else entries = toggleLeaveDay(entries, date, type, newId);
      return { ...s, job: { ...s.job, entries } };
    });
    setLast(date);
    setMsg("");
  };
  const remove = (id: string) => update((s) => ({ ...s, job: { ...s.job, entries: s.job.entries.filter((x) => x.id !== id) } }));

  if (!job.enabled || !job.leaves)
    return (
      <div className="page">
        <h1 className="page-title mb-4">Ferie e permessi</h1>
        <div className="card max-w-xl">
          <p>Questa sezione si attiva da <Link className="underline" href="/impostazioni#lavoro">Impostazioni › Lavoro</Link>, inserendo il tuo orario.</p>
        </div>
      </div>
    );

  const upcoming = job.entries.filter((e) => (e.endDate ?? e.date) >= today);
  const past = job.entries.filter((e) => (e.endDate ?? e.date) < today && e.date.startsWith(String(year))).reverse();

  return (
    <div className="page flex flex-col gap-5">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="page-title">Ferie e permessi</h1>
        <Link className="btn py-1" href="/impostazioni#lavoro">Orario e impostazioni</Link>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label={`Saldo ${year}`}>
        <Stat label={`Ferie ${year}`} big={`${b.ferieLeft} gg`} sub={`usate ${b.ferie} su ${b.ferieTot}`} pct={b.ferieTot ? b.ferie / b.ferieTot : 0} color={LEAVE.ferie.color} />
        <Stat label={`Permessi ${year}`} big={fmtHours(Math.max(0, b.permLeft))} sub={`usate ${fmtHours(b.permessoMin)} su ${fmtHours(b.permTot)}`} pct={b.permTot ? b.permessoMin / b.permTot : 0} color={LEAVE.permesso.color} />
        <Stat label="Malattia" big={`${b.malattia} gg`} sub="giorni lavorativi nell'anno" />
        <Stat label="Straordinari" big={fmtHours(b.straordinarioMin)} sub="ore segnate nell'anno" />
      </section>

      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <section className="card">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="flex-1 text-[1.15em] font-semibold capitalize">{first.toLocaleDateString("it-IT", { month: "long", year: "numeric" })}</h2>
            <button className="btn-icon h-9 w-9" onClick={() => shift(-1)} aria-label="Mese precedente"><ChevronLeft size={18} /></button>
            <button className="btn py-1" onClick={() => setMonth(today.slice(0, 7))}>Oggi</button>
            <button className="btn-icon h-9 w-9" onClick={() => shift(1)} aria-label="Mese successivo"><ChevronRight size={18} /></button>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Cosa segni cliccando sui giorni">
            <span className="mr-1 text-[0.9em] text-muted">Clicca i giorni per segnare:</span>
            {(Object.keys(LEAVE) as LeaveType[]).map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={type === t}
                onClick={() => setType(t)}
                className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.9em]"
                style={type === t ? { borderColor: LEAVE[t].color, background: `color-mix(in srgb, ${LEAVE[t].color} 22%, var(--background))`, fontWeight: 600 } : { borderColor: "var(--line, #ddd)" }}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: LEAVE[t].color }} />
                {LEAVE[t].label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[0.8em] text-muted">{WD.map((w) => <div key={w}>{w}</div>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {days.map((d) => {
              const inMonth = d.date.startsWith(month);
              const work = slotMinutes(d.slots);
              const e = d.entries[0];
              const color = e ? LEAVE[e.type].color : d.holiday ? "#f59e0b" : null;
              return (
                <button
                  key={d.date}
                  onClick={(ev) => clickDay(d.date, ev.shiftKey)}
                  aria-pressed={!!e}
                  aria-label={`${fmt(d.date)}${e ? `: ${LEAVE[e.type].label}` : d.holiday ? `: ${d.holiday}` : ""}`}
                  className={`flex min-h-16 flex-col items-start rounded-lg border p-1.5 text-left text-[0.78em] transition-colors hover:border-accent ${inMonth ? "" : "opacity-40"} ${d.date === today ? "border-accent" : "border-line"}`}
                  style={color ? { background: `color-mix(in srgb, ${color} ${e ? 30 : 18}%, var(--background))`, borderLeft: `4px solid ${color}` } : undefined}
                  title={e && e.type === type && !e.start ? `Clic per togliere ${LEAVE[type].label.toLowerCase()}` : `Clic per segnare ${LEAVE[type].label.toLowerCase()}`}
                >
                  <span className="font-semibold">{Number(d.date.slice(8))}</span>
                  {e ? <span className="w-full truncate">{LEAVE[e.type].short}{e.start && e.end ? ` ${e.start}–${e.end}` : ""}</span> : d.holiday ? <span className="w-full truncate">{d.holiday}</span> : work ? <span className="text-muted">{fmtHours(work)}</span> : null}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[0.82em] text-muted">Un clic segna il giorno, un altro clic lo toglie. Tieni premuto Maiusc mentre clicchi per segnare tutti i giorni lavorativi tra l&apos;ultimo giorno cliccato e questo.</p>
        </section>

        <aside className="flex flex-col gap-4">
          <form onSubmit={add} className="card flex flex-col gap-3">
            <h2 className="font-semibold">Periodo o permesso a ore</h2>
            <label className="flex flex-col gap-1 text-[0.9em]">
              Tipo
              <select className="input" value={type} onChange={(e) => setType(e.target.value as LeaveType)}>
                {(Object.keys(LEAVE) as LeaveType[]).map((t) => <option key={t} value={t}>{LEAVE[t].label}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[0.9em]">Dal<input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
              <label className="flex flex-col gap-1 text-[0.9em]">Al (facoltativo)<input type="date" className="input" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
            </div>
            {hourly && (
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[0.9em]">Dalle<input type="time" className="input" value={hours.start} onChange={(e) => setHours({ ...hours, start: e.target.value })} /></label>
                <label className="flex flex-col gap-1 text-[0.9em]">Alle<input type="time" className="input" value={hours.end} onChange={(e) => setHours({ ...hours, end: e.target.value })} /></label>
                {type === "permesso" && <span className="col-span-2 text-[0.82em] text-muted">Senza orario vale tutta la giornata.</span>}
              </div>
            )}
            <input className="input" placeholder="Nota (facoltativa): es. visita medica, viaggio…" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn btn-primary">Aggiungi {LEAVE[type].label.toLowerCase()}</button>
            {msg && <p className="text-[0.9em]" role="status">{msg}</p>}
          </form>

          <section className="card">
            <h2 className="mb-2 font-semibold">In programma</h2>
            <EntryList entries={upcoming} onRemove={remove} empty="Niente in programma." />
            {past.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-[0.9em] text-muted">Già fatti nel {year} ({past.length})</summary>
                <div className="mt-2"><EntryList entries={past} onRemove={remove} empty="" /></div>
              </details>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, big, sub, pct, color }: { label: string; big: string; sub: string; pct?: number; color?: string }) {
  return (
    <div className="card flex flex-col gap-1">
      <span className="text-[0.85em] text-muted">{label}</span>
      <span className="text-[1.8em] font-bold leading-tight tabular-nums">{big}</span>
      <span className="text-[0.85em] text-muted">{sub}</span>
      {pct !== undefined && (
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-hover">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct * 100)}%`, background: color }} />
        </div>
      )}
    </div>
  );
}

function EntryList({ entries, onRemove, empty }: { entries: LeaveEntry[]; onRemove: (id: string) => void; empty: string }) {
  if (!entries.length) return empty ? <p className="text-muted">{empty}</p> : null;
  return (
    <ul className="flex flex-col gap-1.5">
      {entries.map((e) => (
        <li key={e.id} className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: LEAVE[e.type].color }} />
          <div className="min-w-0 flex-1">
            <div className="font-medium">{LEAVE[e.type].label}{e.start && e.end ? ` ${e.start}–${e.end}` : ""}</div>
            <div className="truncate text-[0.85em] text-muted">{fmt(e.date)}{e.endDate ? ` → ${fmt(e.endDate)}` : ""}{e.note ? ` · ${e.note}` : ""}</div>
          </div>
          <button className="btn-icon h-8 w-8" onClick={() => onRemove(e.id)} aria-label={`Elimina ${LEAVE[e.type].label} del ${fmt(e.date)}`}><Trash2 size={15} /></button>
        </li>
      ))}
    </ul>
  );
}
