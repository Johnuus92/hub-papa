"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { parseAmount, todayIso } from "@/lib/budget";
import type { TxnKind } from "@/lib/types";

export default function TxnForm() {
  const { state, update } = useHub();
  const [kind, setKind] = useState<TxnKind>("spesa");
  const [date, setDate] = useState(todayIso());
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const cats = state.budget.categories.filter((c) => c.kind === kind);
  const [categoryId, setCategoryId] = useState(cats[0]?.id ?? "");
  const [error, setError] = useState("");

  const validCat = cats.some((c) => c.id === categoryId) ? categoryId : cats[0]?.id ?? "";

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseAmount(amount);
    if (!Number.isFinite(n) || n <= 0) {
      setError("Inserisci un importo valido, per esempio 45,90.");
      return;
    }
    setError("");
    update((s) => ({
      ...s,
      budget: {
        ...s.budget,
        transactions: [
          ...s.budget.transactions,
          { id: newId(), date, kind, categoryId: validCat, amount: Math.round(n * 100) / 100, note: note.trim() },
        ],
      },
    }));
    setAmount("");
    setNote("");
  }

  return (
    <form onSubmit={submit} className="card flex flex-col gap-3">
      <h2 className="text-[1.15em] font-semibold">Nuovo movimento</h2>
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
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data" required />
        <select className="input" value={validCat} onChange={(e) => setCategoryId(e.target.value)} aria-label="Categoria">
          {cats.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <input className="input text-right tabular-nums" inputMode="decimal" placeholder="Importo €" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Importo in euro" required />
        <input className="input" placeholder="Nota (facoltativa)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Nota" />
        <button type="submit" className="btn btn-primary">Aggiungi</button>
      </div>
      {error && <p className="text-red-700" role="alert">{error}</p>}
    </form>
  );
}
