"use client";

import Link from "next/link";
import { useHub } from "@/lib/store";
import { formatEur } from "@/lib/budget";
import { usePortfolio } from "@/components/portfolio/usePortfolio";

export default function Portafogli() {
  const { state } = useHub();
  const { totals } = usePortfolio("tutti");
  if (state.portfolios.portfolios.length === 0)
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-muted">Registra i tuoi portafogli per vedere valore, guadagni e cedole.</p>
        <Link href="/portafogli" className="btn btn-primary">Crea un portafoglio</Link>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-3 gap-2 tabular-nums">
        <div><dt className="text-[0.85em] text-muted">Valore</dt><dd className="font-semibold">{formatEur(totals.value)}</dd></div>
        <div><dt className="text-[0.85em] text-muted">Guadagno</dt><dd className={`font-semibold ${totals.pnl < 0 ? "text-critical" : ""}`}>{totals.pnl > 0 ? "+" : ""}{formatEur(totals.pnl)}</dd></div>
        <div><dt className="text-[0.85em] text-muted">Oggi</dt><dd className={`font-semibold ${totals.day < 0 ? "text-critical" : ""}`}>{totals.day > 0 ? "+" : ""}{formatEur(totals.day)}</dd></div>
      </dl>
      <Link href="/portafogli" className="btn self-start">Apri i portafogli</Link>
    </div>
  );
}
