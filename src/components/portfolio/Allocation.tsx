import { formatEur } from "@/lib/budget";
import type { Row } from "./usePortfolio";

const KIND_LABEL: Record<string, string> = { azione: "Azioni", etf: "ETF", obbligazione: "Obbligazioni", fondo: "Fondi", altro: "Altro" };

function Bars({ title, groups }: { title: string; groups: [string, number][] }) {
  const total = groups.reduce((s, [, v]) => s + v, 0);
  const max = Math.max(1, ...groups.map(([, v]) => v));
  return (
    <div>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <ul className="flex flex-col gap-2">
        {groups.map(([k, v]) => (
          <li key={k} title={`${k}: ${formatEur(v)}`}>
            <div className="mb-1 flex justify-between gap-2">
              <span>{k}</span>
              <span className="tabular-nums">{total > 0 ? ((v / total) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 }) : 0}% · {formatEur(v)}</span>
            </div>
            <div className="h-3 rounded-r bg-hover">
              <div className="h-3 rounded-r-[4px] bg-series-1" style={{ width: `${(v / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Allocation({ rows }: { rows: Row[] }) {
  const sum = (key: (r: Row) => string) => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.valueEur != null) m.set(key(r), (m.get(key(r)) ?? 0) + r.valueEur);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  if (rows.every((r) => r.valueEur == null)) return <p className="text-muted">Servono i prezzi attuali per calcolare la ripartizione.</p>;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Bars title="Per tipo" groups={sum((r) => KIND_LABEL[r.asset.kind] ?? r.asset.kind)} />
      <Bars title="Per valuta" groups={sum((r) => r.asset.currency)} />
    </div>
  );
}
