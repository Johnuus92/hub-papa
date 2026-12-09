"use client";

import { useHub } from "@/lib/store";
import { formatEur, parseAmount, todayIso } from "@/lib/budget";
import { timeAgo } from "@/lib/fetcher";
import type { Row } from "./usePortfolio";

const num = (n: number, d = 2) => n.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (n: number) => (n > 0 ? "+" : "") + formatEur(n);

export default function PositionsTable({ rows, total }: { rows: Row[]; total: number }) {
  const { update } = useHub();

  const setManual = (assetId: string, raw: string) => {
    const v = raw.trim() ? parseAmount(raw) : NaN;
    update((s) => ({
      ...s,
      portfolios: {
        ...s.portfolios,
        assets: s.portfolios.assets.map((a) =>
          a.id === assetId ? { ...a, manualPrice: Number.isFinite(v) && v > 0 ? v : null, manualPriceDate: Number.isFinite(v) && v > 0 ? todayIso() : null } : a,
        ),
      },
    }));
  };

  if (rows.length === 0) return <p className="text-muted">Nessuna posizione aperta. Registra un acquisto per iniziare.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-right tabular-nums">
        <thead className="text-muted">
          <tr className="border-b border-line">
            <th className="py-2 pr-3 text-left font-medium">Titolo</th>
            <th className="py-2 pr-3 font-medium">Quantità</th>
            <th className="py-2 pr-3 font-medium">Prezzo medio</th>
            <th className="py-2 pr-3 font-medium">Prezzo attuale</th>
            <th className="py-2 pr-3 font-medium">Valore</th>
            <th className="py-2 pr-3 font-medium">Guadagno</th>
            <th className="py-2 font-medium">Peso</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const bond = r.asset.kind === "obbligazione";
            const unit = bond ? "%" : ` ${r.asset.currency}`;
            return (
              <tr key={r.asset.id} className="border-b border-line align-top last:border-0">
                <td className="py-2 pr-3 text-left">
                  <div className="font-medium">{r.asset.name}</div>
                  <div className="text-[0.8em] text-muted">
                    {[r.asset.symbol, r.asset.isin, r.asset.kind].filter(Boolean).join(" · ")}
                    {r.ytm != null && ` · rend. a scadenza ${num(r.ytm)}%`}
                  </div>
                </td>
                <td className="py-2 pr-3">{num(r.qty, bond ? 0 : r.qty % 1 ? 4 : 0)}</td>
                <td className="py-2 pr-3">{num(r.avgCost, bond ? 3 : 2)}{unit}</td>
                <td className="py-2 pr-3">
                  {r.priceSource === "auto" ? (
                    <>
                      <div>{num(r.price!, bond ? 3 : 2)}{unit}</div>
                      <div className="text-[0.75em] text-muted">auto · {timeAgo(r.priceTime)}</div>
                    </>
                  ) : (
                    <>
                      <input
                        className="input w-28 py-1 text-right"
                        inputMode="decimal"
                        defaultValue={r.asset.manualPrice != null ? r.asset.manualPrice.toLocaleString("it-IT", { maximumFractionDigits: 4 }) : ""}
                        placeholder="Prezzo"
                        onBlur={(e) => setManual(r.asset.id, e.target.value)}
                        aria-label={`Prezzo attuale di ${r.asset.name}`}
                      />
                      <div className="text-[0.75em] text-muted">
                        {r.error ? "⚠ automatico non disponibile, " : ""}manuale{r.asset.manualPriceDate ? ` · ${new Date(r.asset.manualPriceDate).toLocaleDateString("it-IT")}` : ""}
                      </div>
                    </>
                  )}
                </td>
                <td className="py-2 pr-3 font-medium">{r.valueEur != null ? formatEur(r.valueEur) : "–"}</td>
                <td className={`py-2 pr-3 ${r.pnlEur != null && r.pnlEur < 0 ? "text-critical" : ""}`}>
                  {r.pnlEur != null ? (
                    <>
                      <div>{r.pnlEur < 0 && <span aria-hidden>▼ </span>}{signed(r.pnlEur)}</div>
                      <div className="text-[0.8em]">{r.pnlPct != null ? `${r.pnlPct > 0 ? "+" : ""}${num(r.pnlPct)}%` : ""}</div>
                    </>
                  ) : "–"}
                </td>
                <td className="py-2">{r.valueEur != null && total > 0 ? `${num((r.valueEur / total) * 100, 1)}%` : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
