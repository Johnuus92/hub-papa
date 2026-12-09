"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { formatEur, parseAmount } from "@/lib/budget";
import { project } from "@/lib/finance";
import { usePortfolio } from "./usePortfolio";
import TradeForm from "./TradeForm";
import PositionsTable from "./PositionsTable";
import Allocation from "./Allocation";
import ProjectionChart from "./ProjectionChart";

type Tab = "posizioni" | "movimenti" | "cedole" | "stime";

export default function PortfoliosPage() {
  const { state, update } = useHub();
  const pd = state.portfolios;
  const [sel, setSel] = useState<string>(pd.portfolios[0]?.id ?? "tutti");
  const [tab, setTab] = useState<Tab>("posizioni");
  const [refresh, setRefresh] = useState(0);
  const [newName, setNewName] = useState("");
  const current = pd.portfolios.find((p) => p.id === sel);
  const { rows, totals, coupons, trades, loading } = usePortfolio(current ? current.id : "tutti", refresh);

  function addPortfolio(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = newId();
    update((s) => ({ ...s, portfolios: { ...s.portfolios, portfolios: [...s.portfolios.portfolios, { id, name: newName.trim() }] } }));
    setSel(id);
    setNewName("");
  }

  function removePortfolio(id: string) {
    if (pd.trades.some((t) => t.portfolioId === id)) return;
    update((s) => ({ ...s, portfolios: { ...s.portfolios, portfolios: s.portfolios.portfolios.filter((p) => p.id !== id) } }));
    setSel("tutti");
  }

  const tiles = [
    { label: "Valore attuale", value: formatEur(totals.value), note: totals.missing ? `${totals.missing} titoli senza prezzo` : null },
    { label: "Investito", value: formatEur(totals.cost) },
    { label: "Guadagno o perdita", value: `${totals.pnl > 0 ? "+" : ""}${formatEur(totals.pnl)}`, note: totals.pnlPct != null ? `${totals.pnlPct > 0 ? "+" : ""}${totals.pnlPct.toLocaleString("it-IT", { maximumFractionDigits: 2 })}%` : null, neg: totals.pnl < 0 },
    { label: "Oggi", value: `${totals.day > 0 ? "+" : ""}${formatEur(totals.day)}`, neg: totals.day < 0 },
    { label: "Cedole prossimi 12 mesi", value: formatEur(totals.coupons12), note: "lorde" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.8em] font-semibold">Portafogli</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-auto" value={current ? sel : "tutti"} onChange={(e) => setSel(e.target.value)} aria-label="Portafoglio">
            <option value="tutti">Tutti i portafogli</option>
            {pd.portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {current && (
            <button className="btn-icon h-10 w-10" onClick={() => removePortfolio(current.id)} disabled={pd.trades.some((t) => t.portfolioId === current.id)} title="Elimina (solo se vuoto)" aria-label="Elimina portafoglio">✕</button>
          )}
          <form onSubmit={addPortfolio} className="flex gap-2">
            <input className="input w-48" placeholder="Nuovo portafoglio" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Nome nuovo portafoglio" />
            <button className="btn">Crea</button>
          </form>
          <button className="btn" onClick={() => setRefresh((r) => r + 1)} disabled={loading}>{loading ? "Aggiorno…" : "Aggiorna prezzi"}</button>
        </div>
      </header>

      {pd.portfolios.length === 0 ? (
        <section className="card">
          <p className="mb-2">Crea il primo portafoglio, per esempio “Fineco” o “Obbligazioni”, con il campo qui sopra.</p>
          <p className="text-muted">I prezzi di azioni ed ETF si aggiornano da soli quando il titolo ha un simbolo. Per le obbligazioni e i titoli senza prezzo automatico basta scriverlo nella tabella.</p>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {tiles.map((t) => (
              <div key={t.label} className="card py-4">
                <div className="text-muted">{t.label}</div>
                <div className={`text-[1.45em] font-semibold tabular-nums ${t.neg ? "text-critical" : ""}`}>{t.neg && <span aria-hidden>▼ </span>}{t.value}</div>
                {t.note && <div className="text-[0.85em] text-muted">{t.note}</div>}
              </div>
            ))}
          </div>

          {current ? <TradeForm key={current.id} portfolioId={current.id} /> : (
            <p className="text-muted">Scegli un portafoglio in alto per registrare acquisti e vendite.</p>
          )}

          <div className="flex flex-wrap gap-2" role="tablist">
            {([["posizioni", "Posizioni"], ["movimenti", "Movimenti"], ["cedole", "Cedole"], ["stime", "Stime"]] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? "chip-active" : ""}`} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>

          {tab === "posizioni" && (
            <>
              <section className="card"><PositionsTable rows={rows} total={totals.value} /></section>
              <section className="card"><Allocation rows={rows} /></section>
            </>
          )}
          {tab === "movimenti" && <TradesList trades={trades} />}
          {tab === "cedole" && (
            <section className="card">
              <h2 className="mb-3 text-[1.15em] font-semibold">Cedole nei prossimi 12 mesi</h2>
              {coupons.length === 0 ? <p className="text-muted">Nessuna cedola prevista.</p> : (
                <ul className="flex flex-col divide-y divide-line">
                  {coupons.map((c, i) => (
                    <li key={i} className="flex justify-between gap-4 py-2 tabular-nums">
                      <span>{c.date.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })} · {c.asset.name}</span>
                      <span className="font-medium">{formatEur(c.amountEur)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[0.85em] text-muted">Importi lordi, calcolati da cedola, frequenza e scadenza. Le date sono indicative.</p>
            </section>
          )}
          {tab === "stime" && <Stime start={totals.value} />}
        </>
      )}
      <p className="text-[0.8em] text-muted">Prezzi automatici da Yahoo Finance (gratuito, possibile ritardo). Le stime sono indicative e non sono una consulenza finanziaria.</p>
    </div>
  );
}

function TradesList({ trades }: { trades: ReturnType<typeof usePortfolio>["trades"] }) {
  const { state, update } = useHub();
  const assets = new Map(state.portfolios.assets.map((a) => [a.id, a]));
  const pnames = new Map(state.portfolios.portfolios.map((p) => [p.id, p.name]));
  const sorted = [...trades].sort((a, b) => b.date.localeCompare(a.date));
  const remove = (id: string) => update((s) => ({ ...s, portfolios: { ...s.portfolios, trades: s.portfolios.trades.filter((t) => t.id !== id) } }));
  if (sorted.length === 0) return <section className="card"><p className="text-muted">Nessun movimento.</p></section>;
  return (
    <section className="card overflow-x-auto">
      <table className="w-full text-right tabular-nums">
        <thead className="text-muted">
          <tr className="border-b border-line">
            <th className="py-2 pr-3 text-left font-medium">Data</th>
            <th className="py-2 pr-3 text-left font-medium">Titolo</th>
            <th className="py-2 pr-3 text-left font-medium">Portafoglio</th>
            <th className="py-2 pr-3 font-medium">Tipo</th>
            <th className="py-2 pr-3 font-medium">Quantità</th>
            <th className="py-2 pr-3 font-medium">Prezzo</th>
            <th className="py-2 pr-3 font-medium">Commissioni</th>
            <th className="py-2"><span className="sr-only">Azioni</span></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((t) => {
            const a = assets.get(t.assetId);
            return (
              <tr key={t.id} className="border-b border-line last:border-0">
                <td className="py-2 pr-3 text-left">{new Date(t.date + "T12:00").toLocaleDateString("it-IT")}</td>
                <td className="py-2 pr-3 text-left">{a?.name ?? "?"}</td>
                <td className="py-2 pr-3 text-left text-muted">{pnames.get(t.portfolioId)}</td>
                <td className="py-2 pr-3">{t.side === "acquisto" ? "Acquisto" : "Vendita"}</td>
                <td className="py-2 pr-3">{t.qty.toLocaleString("it-IT")}</td>
                <td className="py-2 pr-3">{t.price.toLocaleString("it-IT")}{a?.kind === "obbligazione" ? "%" : ` ${a?.currency ?? ""}`}</td>
                <td className="py-2 pr-3">{t.fees.toLocaleString("it-IT")}</td>
                <td className="py-2"><button className="btn-icon" onClick={() => remove(t.id)} aria-label="Elimina movimento">✕</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Stime({ start }: { start: number }) {
  const { state, update } = useHub();
  const p = state.portfolios.projection;
  const [base, setBase] = useState<string>("");
  const startValue = base.trim() ? parseAmount(base) || 0 : start;
  const setP = (patch: Partial<typeof p>) => update((s) => ({ ...s, portfolios: { ...s.portfolios, projection: { ...s.portfolios.projection, ...patch } } }));

  const series = useMemo(
    () => p.scenarios.map((sc) => ({ label: `${sc.label} ${sc.rate.toLocaleString("it-IT")}%`, values: project(startValue, p.monthly, sc.rate, p.years, p.inflation) })),
    [p, startValue],
  );
  const invested = useMemo(() => Array.from({ length: p.years + 1 }, (_, i) => startValue + p.monthly * 12 * i), [p.years, p.monthly, startValue]);

  const field = (label: string, value: number, onChange: (n: number) => void, suffix: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-2">
        <input className="input w-full text-right" inputMode="decimal" defaultValue={value.toLocaleString("it-IT")} onBlur={(e) => { const n = parseAmount(e.target.value); if (Number.isFinite(n)) onChange(n); }} />
        <span className="text-muted">{suffix}</span>
      </span>
    </label>
  );

  return (
    <section className="card flex flex-col gap-5">
      <h2 className="text-[1.15em] font-semibold">Quanto potrebbe valere</h2>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="text-muted">Capitale di partenza</span>
          <input className="input text-right" inputMode="decimal" placeholder={formatEur(start)} value={base} onChange={(e) => setBase(e.target.value)} />
        </label>
        {field("Versamento mensile", p.monthly, (n) => setP({ monthly: Math.max(0, n) }), "€")}
        {field("Anni", p.years, (n) => setP({ years: Math.max(1, Math.min(40, Math.round(n))) }), "")}
        {field("Inflazione annua", p.inflation, (n) => setP({ inflation: n }), "%")}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {p.scenarios.map((sc, i) =>
          field(`Scenario ${sc.label}: rendimento annuo`, sc.rate, (n) => setP({ scenarios: p.scenarios.map((x, j) => (j === i ? { ...x, rate: n } : x)) }), "%"),
        )}
      </div>
      <ProjectionChart series={series} invested={invested} />
      <p className="text-[0.85em] text-muted">
        Valori {p.inflation ? "in euro di oggi (già scontati per l'inflazione)" : "nominali"}, capitalizzazione mensile, al lordo di tasse e costi. Il capitale di partenza vuoto usa il valore attuale del portafoglio.
      </p>
    </section>
  );
}
