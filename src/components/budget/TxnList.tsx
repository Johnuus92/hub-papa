"use client";

import { useState } from "react";
import { useHub } from "@/lib/store";
import { formatEur } from "@/lib/budget";
import type { Transaction } from "@/lib/types";
import { Pencil, PiggyBank } from "lucide-react";
import TxnForm from "./TxnForm";

export default function TxnList({ txns }: { txns: Transaction[] }) {
  const { state, update } = useHub();
  const names = new Map(state.budget.categories.map((c) => [c.id, c.name]));
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const sorted = [...txns].sort((a, b) => b.date.localeCompare(a.date));
  const LIMIT = 25;
  const shown = all ? sorted : sorted.slice(0, LIMIT);

  const remove = (id: string) =>
    update((s) => ({
      ...s,
      budget: { ...s.budget, transactions: s.budget.transactions.filter((t) => t.id !== id) },
    }));

  if (sorted.length === 0) return <p className="text-muted">Nessun movimento in questo periodo.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead className="text-muted">
          <tr className="border-b border-line">
            <th className="py-2 pr-3 font-medium">Data</th>
            <th className="py-2 pr-3 font-medium">Categoria</th>
            <th className="py-2 pr-3 font-medium">Nome e nota</th>
            <th className="py-2 pr-3 text-right font-medium">Importo</th>
            <th className="py-2"><span className="sr-only">Azioni</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((t) => editing === t.id ? (
            <tr key={t.id} className="border-b border-line last:border-0"><td colSpan={5}><TxnForm edit={t} onDone={() => setEditing(null)} /></td></tr>
          ) : (
            <tr key={t.id} className="border-b border-line last:border-0">
              <td className="py-2 pr-3 tabular-nums">{new Date(t.date + "T12:00").toLocaleDateString("it-IT")}</td>
              <td className="py-2 pr-3">{names.get(t.categoryId) ?? "Senza categoria"}{t.kind === "risparmio" && <span className="ml-2 whitespace-nowrap text-[0.85em] text-muted"><PiggyBank size={14} className="mr-1 inline align-[-2px]" aria-hidden />Risparmio</span>}</td>
              <td className="py-2 pr-3 text-muted">{t.name && <span className="font-medium text-foreground">{t.name}</span>}{t.name && t.note ? " · " : ""}{t.note}</td>
              <td className="py-2 pr-3 text-right font-medium tabular-nums">
                {t.kind === "entrata" ? "+" : "−"}{formatEur(t.amount)}
              </td>
              <td className="whitespace-nowrap py-2 text-right">
                <button className="btn-icon mr-1.5" onClick={() => setEditing(t.id)} aria-label={`Modifica movimento del ${t.date}`} title="Modifica"><Pencil size={15} aria-hidden /></button>
                <button className="btn-icon" onClick={() => remove(t.id)} aria-label={`Elimina movimento del ${t.date}`}>✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length > LIMIT && (
        <button className="btn mt-3" onClick={() => setAll((v) => !v)}>
          {all ? "Mostra meno" : `Mostra tutti (${sorted.length})`}
        </button>
      )}
    </div>
  );
}
