"use client";

import Link from "next/link";
import { useHub } from "@/lib/store";
import { byCategory, formatEur, inMonth, todayIso, totals } from "@/lib/budget";

export default function BudgetMese() {
  const { state } = useHub();
  const txns = inMonth(state.budget.transactions, todayIso().slice(0, 7));
  const t = totals(txns);
  const over = byCategory(state.budget, txns, "spesa").filter(
    (r) => r.category.monthlyLimit && r.total > r.category.monthlyLimit,
  );

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] tabular-nums">
        <div><dt className="text-[0.85em] text-muted">Entrate</dt><dd className="font-semibold">{formatEur(t.entrate)}</dd></div>
        <div><dt className="text-[0.85em] text-muted">Spese</dt><dd className="font-semibold">{formatEur(t.spese)}</dd></div>
        {t.risparmi > 0 && <div><dt className="text-[0.85em] text-muted">Risparmi</dt><dd className="font-semibold">{formatEur(t.risparmi)}</dd></div>}
        <div><dt className="text-[0.85em] text-muted">Saldo</dt><dd className={`font-semibold ${t.saldo < 0 ? "text-critical" : ""}`}>{formatEur(t.saldo)}</dd></div>
      </dl>
      {over.length > 0 && (
        <p className="font-semibold text-critical">⚠ Limite superato: {over.map((r) => r.category.name).join(", ")}</p>
      )}
      <Link href="/budget" className="btn self-start">Apri il budget</Link>
    </div>
  );
}
