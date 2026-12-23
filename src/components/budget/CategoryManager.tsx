"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { KINDS, KIND_LABEL, KIND_PLURAL, parseAmount } from "@/lib/budget";
import type { BudgetCategory, TxnKind } from "@/lib/types";

export default function CategoryManager() {
  const { state, update } = useHub();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<TxnKind>("spesa");
  const used = new Set(state.budget.transactions.map((t) => t.categoryId));

  const patch = (id: string, p: Partial<BudgetCategory>) =>
    update((s) => ({
      ...s,
      budget: { ...s.budget, categories: s.budget.categories.map((c) => (c.id === id ? { ...c, ...p } : c)) },
    }));

  const remove = (id: string) =>
    update((s) => ({ ...s, budget: { ...s.budget, categories: s.budget.categories.filter((c) => c.id !== id) } }));

  function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    update((s) => ({
      ...s,
      budget: { ...s.budget, categories: [...s.budget.categories, { id: newId(), name: name.trim(), kind, monthlyLimit: null }] },
    }));
    setName("");
  }

  const section = (k: TxnKind) => (
    <div>
      <h3 className="mb-2 font-semibold">{KIND_PLURAL[k]}</h3>
      <ul className="flex flex-col gap-2">
        {state.budget.categories.filter((c) => c.kind === k).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2">
            <input className="input min-w-0 flex-1" value={c.name} onChange={(e) => patch(c.id, { name: e.target.value })} aria-label="Nome categoria" />
            {k === "spesa" && (
              <input
                className="input w-36 text-right tabular-nums"
                inputMode="decimal"
                placeholder="Limite €/mese"
                defaultValue={c.monthlyLimit ?? ""}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  const n = v ? parseAmount(v) : NaN;
                  patch(c.id, { monthlyLimit: Number.isFinite(n) && n > 0 ? n : null });
                }}
                aria-label={`Limite mensile per ${c.name}`}
              />
            )}
            <button
              className="btn-icon"
              onClick={() => remove(c.id)}
              disabled={used.has(c.id)}
              title={used.has(c.id) ? "Ci sono movimenti in questa categoria" : "Elimina"}
              aria-label={`Elimina ${c.name}`}
            >✕</button>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted">Il limite mensile serve per gli avvisi quando una categoria di spesa lo supera.</p>
      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        {section("spesa")}
        {section("entrata")}
        {section("risparmio")}
      </div>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input className="input flex-1" placeholder="Nuova categoria" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome nuova categoria" />
        <select className="input w-auto" value={kind} onChange={(e) => setKind(e.target.value as TxnKind)} aria-label="Tipo">
          {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <button className="btn btn-primary" type="submit">Aggiungi</button>
      </form>
    </div>
  );
}
