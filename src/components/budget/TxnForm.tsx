"use client";

import { useId, useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { isSubCategory, parseAmount, todayIso } from "@/lib/budget";
import { addTransaction, txnNames, updateTransaction } from "@/lib/payments";
import type { Transaction, TxnKind } from "@/lib/types";

/** Nuovo movimento o, con `edit`, modifica di uno esistente. */
export default function TxnForm({ edit, onDone }: { edit?: Transaction; onDone?: () => void }) {
  const { state, update } = useHub();
  const [kind, setKind] = useState<TxnKind>(edit?.kind ?? "spesa");
  const [date, setDate] = useState(edit?.date ?? todayIso());
  const [amount, setAmount] = useState(edit ? String(edit.amount).replace(".", ",") : "");
  const [note, setNote] = useState(edit?.note ?? "");
  const cats = state.budget.categories.filter((c) => c.kind === kind);
  const [categoryId, setCategoryId] = useState(edit?.categoryId ?? cats[0]?.id ?? "");
  const [name, setName] = useState(edit?.name ?? "");
  const [error, setError] = useState("");
  const [remind, setRemind] = useState<number | null>(edit && edit.date > todayIso() ? edit.remindDays ?? null : 1);
  const listId = useId();
  const future = date > todayIso();

  const validCat = cats.some((c) => c.id === categoryId) ? categoryId : cats[0]?.id ?? "";
  const isSub = isSubCategory(cats.find((c) => c.id === validCat));

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseAmount(amount);
    if (!Number.isFinite(n) || n <= 0) {
      setError("Inserisci un importo valido, per esempio 45,90.");
      return;
    }
    if (isSub && !name.trim()) {
      setError("Scrivi il nome dell'abbonamento, per esempio «Netflix».");
      return;
    }
    setError("");
    const id = edit?.id ?? newId();
    const t: Transaction = { id, date, kind, categoryId: validCat, amount: Math.round(n * 100) / 100, note: note.trim(), ...(name.trim() ? { name: name.trim() } : {}), remindDays: future ? remind : null };
    if (edit) {
      update((s) => updateTransaction(s, t));
      onDone?.();
      return;
    }
    update((s) => addTransaction(s, t));
    setName("");
    setAmount("");
    setNote("");
  }

  return (
    <form onSubmit={submit} className={`flex flex-col gap-3 ${edit ? "py-2" : "card"}`} aria-label={edit ? "Modifica movimento" : "Nuovo movimento"}>
      {!edit && <h2 className="text-[1.15em] font-semibold">Nuovo movimento</h2>}
      <div className="flex gap-2" role="radiogroup" aria-label="Tipo di movimento">
        {(["spesa", "entrata"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={`chip ${kind === k ? "chip-active" : ""}`}
          >
            {k === "spesa" ? "Spesa" : "Entrata"}
          </button>
        ))}
      </div>
      <div className={`grid grid-cols-1 gap-2 sm:grid-cols-2 ${edit ? "lg:grid-cols-5" : "lg:grid-cols-6"}`}>
        <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data" required />
        <select className="input" value={validCat} onChange={(e) => setCategoryId(e.target.value)} aria-label="Categoria">
          {cats.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <input className="input" list={listId} placeholder={isSub ? "Nome (es. Netflix)" : "Nome"} value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome" />
        <datalist id={listId}>{txnNames(state, validCat).map((n) => <option key={n} value={n} />)}</datalist>
        <input className="input text-right tabular-nums" inputMode="decimal" placeholder="Importo €" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Importo in euro" required />
        <input className="input" placeholder="Nota (facoltativa)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Nota" />
        {!edit && <button type="submit" className="btn btn-primary">Aggiungi</button>}
      </div>
      {future && (
        <label className="flex flex-wrap items-center gap-2">
          <span>Movimento futuro: avvisami</span>
          <select className="input w-auto" value={remind ?? -1} onChange={(e) => setRemind(Number(e.target.value) < 0 ? null : Number(e.target.value))}>
            <option value={-1}>mai</option>
            <option value={0}>il giorno stesso</option>
            <option value={1}>1 giorno prima</option>
            <option value={3}>3 giorni prima</option>
            <option value={7}>1 settimana prima</option>
          </select>
          <span className="text-[0.9em] text-muted">Comparirà nelle notifiche e nel calendario.</span>
        </label>
      )}
      {error && <p className="text-red-700" role="alert">{error}</p>}
      {edit && (
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary">Salva</button>
          <button type="button" className="btn" onClick={onDone}>Annulla</button>
        </div>
      )}
    </form>
  );
}
