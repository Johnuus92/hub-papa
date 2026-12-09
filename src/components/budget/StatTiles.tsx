import { formatEur, type Totals } from "@/lib/budget";

export default function StatTiles({ t, compare }: { t: Totals; compare?: { label: string; t: Totals } }) {
  const tiles = [
    { label: "Entrate", value: formatEur(t.entrate), prev: compare?.t.entrate },
    { label: "Spese", value: formatEur(t.spese), prev: compare?.t.spese },
    { label: "Saldo", value: formatEur(t.saldo), prev: compare?.t.saldo, tone: t.saldo < 0 ? "neg" : "pos" },
    {
      label: "Risparmio",
      value: t.risparmio === null ? "–" : `${t.risparmio.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((x) => (
        <div key={x.label} className="card py-4">
          <div className="text-muted">{x.label}</div>
          <div className={`text-[1.6em] font-semibold tabular-nums ${x.tone === "neg" ? "text-red-700" : ""}`}>
            {x.tone === "neg" && <span aria-hidden>▼ </span>}
            {x.value}
          </div>
          {compare && x.prev !== undefined && (
            <div className="text-[0.85em] text-muted tabular-nums">
              {compare.label}: {formatEur(x.prev)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
