"use client";

import { useState, type FormEvent } from "react";
import PeoplePicker from "@/components/people/PeoplePicker";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { parseAmount, todayIso } from "@/lib/budget";
import type { Deadline, DeadlineCategory, Repeat } from "@/lib/types";

export interface FormTemplate {
  title: string;
  kind: Deadline["kind"];
  repeat: Repeat;
  remindDays: number;
  note: string;
  category: DeadlineCategory;
}

export const REPEATS: [Repeat, string][] = [
  ["no", "Una volta"], ["settimanale", "Ogni settimana"], ["mensile", "Ogni mese"], ["bimestrale", "Ogni 2 mesi"],
  ["trimestrale", "Ogni 3 mesi"], ["quadrimestrale", "Ogni 4 mesi"], ["semestrale", "Ogni 6 mesi"], ["annuale", "Ogni anno"], ["biennale", "Ogni 2 anni"],
];
export const REMINDS: [number, string][] = [[0, "Il giorno stesso"], [1, "1 giorno prima"], [3, "3 giorni prima"], [7, "1 settimana prima"], [14, "2 settimane prima"], [30, "1 mese prima"]];

export default function DeadlineForm({ edit, onDone, template }: { edit?: Deadline; onDone?: () => void; template?: FormTemplate }) {
  const { update } = useHub();
  const [kind, setKind] = useState<Deadline["kind"]>(edit?.kind ?? template?.kind ?? "pagamento");
  const [title, setTitle] = useState(edit?.title ?? template?.title ?? "");
  const [amount, setAmount] = useState(edit?.amount != null ? edit.amount.toLocaleString("it-IT") : "");
  const [date, setDate] = useState(edit?.date ?? todayIso());
  const [time, setTime] = useState(edit?.time ?? "");
  const [repeat, setRepeat] = useState<Repeat>(edit?.repeat ?? template?.repeat ?? "no");
  const [remind, setRemind] = useState(edit?.remindDays ?? template?.remindDays ?? 1);
  const [note, setNote] = useState(edit?.note ?? template?.note ?? "");
  const [people, setPeople] = useState<string[]>(edit?.people ?? []);
  const [err, setErr] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setErr("Scrivi una descrizione.");
    const a = amount.trim() ? parseAmount(amount) : null;
    if (a !== null && !Number.isFinite(a)) return setErr("Importo non valido.");
    const d: Deadline = {
      id: edit?.id ?? newId(),
      title: title.trim(),
      kind,
      amount: a,
      date,
      time,
      repeat,
      remindDays: remind,
      note: note.trim(),
      done: edit?.done ?? [],
      ...(people.length ? { people } : {}),
      category: edit?.category ?? template?.category,
      ...(edit?.preset ? { preset: edit.preset } : {}),
      ...(edit?.plan ? { plan: edit.plan } : {}),
      ...(edit?.until ? { until: edit.until } : {}),
      ...(edit?.opens ? { opens: shiftOpens(edit, date) } : {}),
    };
    update((s) => ({
      ...s,
      notifications: {
        ...s.notifications,
        deadlines: edit ? s.notifications.deadlines.map((x) => (x.id === d.id ? d : x)) : [...s.notifications.deadlines, d],
      },
    }));
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
    setErr("");
    if (!edit) {
      setTitle("");
      setAmount("");
      setNote("");
      setPeople([]);
    }
    onDone?.();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo">
        {([["pagamento", "Pagamento da fare"], ["incasso", "Pagamento a favore"], ["promemoria", "Promemoria"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={`chip ${kind === k ? "chip-active" : ""}`} onClick={() => setKind(k)}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input className="input lg:col-span-2" placeholder={kind === "promemoria" ? "Es. Rinnovo patente" : kind === "incasso" ? "Es. Affitto appartamento" : "Es. Bolletta luce, IMU, assicurazione auto"} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Descrizione" />
        {kind !== "promemoria" && <input className="input text-right" inputMode="decimal" placeholder="Importo € (facoltativo)" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Importo" />}
        <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data" required />
        <input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Ora (facoltativa)" />
        <select className="input" value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)} aria-label="Ripetizione">
          {REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className="input" value={remind} onChange={(e) => setRemind(Number(e.target.value))} aria-label="Avviso">
          {REMINDS.map(([v, l]) => <option key={v} value={v}>Avvisami {l.toLowerCase()}</option>)}
        </select>
        <input className="input" placeholder="Nota" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Nota" />
      </div>
      <PeoplePicker value={people} onChange={setPeople} title="Con chi (facoltativo: lo vedranno nel loro calendario)" />
      <div className="flex gap-2">
        <button className="btn btn-primary">{edit ? "Salva" : "Aggiungi"}</button>
        {onDone && edit && <button type="button" className="btn" onClick={onDone}>Annulla</button>}
      </div>
      {err && <p className="text-critical" role="alert">{err}</p>}
    </form>
  );
}

/** Se si sposta la data di una scadenza con finestra, la finestra si sposta con lei. */
function shiftOpens(d: Deadline, newDate: string) {
  if (!d.opens) return undefined;
  const diff = new Date(newDate + "T12:00:00").getTime() - new Date(d.date + "T12:00:00").getTime();
  const o = new Date(new Date(d.opens + "T12:00:00").getTime() + diff);
  return `${o.getFullYear()}-${String(o.getMonth() + 1).padStart(2, "0")}-${String(o.getDate()).padStart(2, "0")}`;
}
