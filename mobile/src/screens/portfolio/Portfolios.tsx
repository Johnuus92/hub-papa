"use client";

import { useMemo, useState } from "react";
import { BriefcaseBusiness, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { formatEur, parseAmount } from "@/lib/budget";
import { project } from "@/lib/finance";
import { usePortfolio, type Row as PRow } from "@/components/portfolio/usePortfolio";
import TradeForm from "@/components/portfolio/TradeForm";
import Allocation from "@/components/portfolio/Allocation";
import ProjectionChart from "@/components/portfolio/ProjectionChart";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, Empty, Row, Section, Segmented } from "@m/ui/kit";
import { actionSheet, confirm, prompt, SwipeRow, toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";

type Tab = "posizioni" | "movimenti" | "cedole" | "stime";
export const SEL_KEY = "hub-m:portafoglio";
export const signed = (n: number) => (n > 0 ? "+" : "") + formatEur(n);
export const pct = (n: number | null) => (n == null ? "" : `${n > 0 ? "+" : ""}${n.toLocaleString("it-IT", { maximumFractionDigits: 2 })}%`);

/** Pillola verde/rossa come nell'app Azioni. */
export function Pill({ value, text }: { value: number | null; text: string }) {
  const bg = value == null ? "var(--ios-gray)" : value < 0 ? "var(--ios-red)" : "#34c759";
  return <span className="min-w-[78px] rounded-md px-2 py-1 text-right t-sub font-semibold tabular-nums text-white" style={{ background: bg }}>{text || "—"}</span>;
}

export default function Portfolios() {
  const { state, update } = useHub();
  const nav = useNav();
  const pd = state.portfolios;
  const [sel, setSelState] = useState<string>(() => (typeof window !== "undefined" && localStorage.getItem(SEL_KEY)) || pd.portfolios[0]?.id || "tutti");
  const setSel = (v: string) => { setSelState(v); localStorage.setItem(SEL_KEY, v); };
  const current = pd.portfolios.find((p) => p.id === sel);
  const [tab, setTab] = useState<Tab>("posizioni");
  const [refresh, setRefresh] = useState(0);
  const [trading, setTrading] = useState<string | null>(null);
  const { rows, totals, coupons, trades, loading } = usePortfolio(current ? current.id : "tutti", refresh);

  async function addPortfolio() {
    const name = await prompt({ title: "Nuovo portafoglio", message: "Per esempio “Fineco” o “Obbligazioni”.", placeholder: "Nome", ok: "Crea" });
    if (!name?.trim()) return;
    const id = newId();
    update((s) => ({ ...s, portfolios: { ...s.portfolios, portfolios: [...s.portfolios.portfolios, { id, name: name.trim() }] } }));
    setSel(id);
  }
  async function managePortfolio(id: string) {
    const p = pd.portfolios.find((x) => x.id === id);
    if (!p) return;
    const used = pd.trades.some((t) => t.portfolioId === id);
    actionSheet({
      title: p.name,
      actions: [
        { label: "Rinomina", onPress: async () => {
          const n = await prompt({ title: "Rinomina portafoglio", value: p.name, ok: "Salva" });
          if (n?.trim()) update((s) => ({ ...s, portfolios: { ...s.portfolios, portfolios: s.portfolios.portfolios.map((x) => (x.id === id ? { ...x, name: n.trim() } : x)) } }));
        } },
        { label: used ? "Elimina (prima togli i movimenti)" : "Elimina", destructive: true, disabled: used, onPress: async () => {
          if (!(await confirm({ title: `Eliminare “${p.name}”?`, ok: "Elimina", destructive: true }))) return;
          update((s) => ({ ...s, portfolios: { ...s.portfolios, portfolios: s.portfolios.portfolios.filter((x) => x.id !== id) } }));
          setSel("tutti");
        } },
      ],
    });
  }
  function newTrade() {
    if (current) return setTrading(current.id);
    if (pd.portfolios.length === 1) return setTrading(pd.portfolios[0].id);
    actionSheet({ title: "In quale portafoglio?", actions: pd.portfolios.map((p) => ({ label: p.name, onPress: () => setTrading(p.id) })) });
  }

  const right = (
    <div className="flex items-center gap-1">
      <BarButton icon={RefreshCw} label="Aggiorna prezzi" onPress={() => setRefresh((r) => r + 1)} />
      {pd.portfolios.length > 0 && <BarButton icon={Plus} label="Nuovo movimento" onPress={newTrade} />}
    </div>
  );

  return (
    <Screen title="Portafogli" large right={right} onRefresh={async () => setRefresh((r) => r + 1)}>
      {pd.portfolios.length === 0 ? (
        <Section>
          <div className="row-wrap">
            <Empty icon={BriefcaseBusiness} title="Nessun portafoglio" text="Crea il primo portafoglio, per esempio “Fineco”. I prezzi di azioni ed ETF si aggiornano da soli; per le obbligazioni basta scrivere il prezzo." action={<button className="btn-filled" onClick={addPortfolio}><Plus size={16} /> Crea portafoglio</button>} />
          </div>
        </Section>
      ) : (
        <>
          <div className="snap-x mb-3 gap-2 px-4">
            {[{ id: "tutti", name: "Tutti" }, ...pd.portfolios].map((p) => (
              <button key={p.id} className={`press whitespace-nowrap rounded-full px-3.5 py-1.5 t-sub font-medium ${sel === p.id || (p.id === "tutti" && !current) ? "bg-tint text-white" : "bg-ios-cell"}`}
                onClick={() => (sel === p.id && p.id !== "tutti" ? managePortfolio(p.id) : setSel(p.id))}
                onContextMenu={(e) => { e.preventDefault(); if (p.id !== "tutti") managePortfolio(p.id); }}>
                {p.name}
              </button>
            ))}
            <button className="press flex items-center gap-1 whitespace-nowrap rounded-full bg-ios-cell px-3 py-1.5 t-sub text-tint" onClick={addPortfolio}><Plus size={15} /> Nuovo</button>
          </div>

          <div className="px-4 pb-4">
            <div className="t-sub text-ios-label2">Valore attuale{loading ? " · aggiorno…" : ""}</div>
            <div className="t-large tabular-nums">{formatEur(totals.value)}</div>
            <div className={`t-headline tabular-nums ${totals.pnl < 0 ? "text-ios-red" : "text-[#34c759]"}`}>{signed(totals.pnl)} {totals.pnlPct != null && `(${pct(totals.pnlPct)})`}</div>
            <div className="mt-1 flex flex-wrap gap-x-4 t-sub text-ios-label2 tabular-nums">
              <span>Oggi <b className={totals.day < 0 ? "text-ios-red" : "text-ios-label"}>{signed(totals.day)}</b></span>
              <span>Investito {formatEur(totals.cost)}</span>
              <span>Cedole 12 mesi {formatEur(totals.coupons12)}</span>
            </div>
            {totals.missing > 0 && <div className="mt-1 t-foot text-ios-orange">{totals.missing} titoli senza prezzo: aprili per scriverlo a mano.</div>}
          </div>

          <div className="px-4 pb-4">
            <Segmented value={tab} onChange={setTab} options={[{ value: "posizioni", label: "Posizioni" }, { value: "movimenti", label: "Movimenti" }, { value: "cedole", label: "Cedole" }, { value: "stime", label: "Stime" }]} />
          </div>

          {tab === "posizioni" && (
            <>
              <Section footer={rows.length ? "Tocca un titolo per i dettagli, il prezzo manuale e i movimenti." : undefined}>
                {rows.map((r) => <PositionCell key={r.asset.id} r={r} total={totals.value} onPress={() => nav.push(`/portafogli/titolo?id=${r.asset.id}${current ? `&p=${current.id}` : ""}`)} />)}
                {rows.length === 0 && <div className="row-wrap"><Empty title="Nessuna posizione aperta" text="Tocca + per registrare il primo acquisto." /></div>}
              </Section>
              {rows.length > 0 && <div className="m-card reused mx-4 mb-6 p-4"><Allocation rows={rows} /></div>}
            </>
          )}
          {tab === "movimenti" && <TradesSection trades={trades} />}
          {tab === "cedole" && (
            <Section header="Prossimi 12 mesi" footer="Importi lordi, calcolati da cedola, frequenza e scadenza. Date indicative.">
              {coupons.map((c, i) => (
                <Row key={i} title={c.asset.name} subtitle={c.date.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })} value={<span className="tabular-nums text-ios-label">{formatEur(c.amountEur)}</span>} />
              ))}
              {coupons.length === 0 && <div className="row-wrap"><Empty title="Nessuna cedola prevista" /></div>}
            </Section>
          )}
          {tab === "stime" && <Stime start={totals.value} />}
        </>
      )}
      <p className="px-8 pb-6 text-center t-foot text-ios-label2">Prezzi da Yahoo Finance (gratuito, possibile ritardo). Le stime sono indicative e non sono una consulenza finanziaria.</p>

      <Sheet open={!!trading} onClose={() => setTrading(null)} title="Nuovo movimento" left={<button onClick={() => setTrading(null)}>Chiudi</button>}>
        {trading && (
          <div className="reused px-4 py-4">
            <p className="mb-3 t-sub text-ios-label2">Portafoglio: <b className="text-ios-label">{pd.portfolios.find((p) => p.id === trading)?.name}</b></p>
            <TradeForm key={trading} portfolioId={trading} />
          </div>
        )}
      </Sheet>
    </Screen>
  );
}

export function PositionCell({ r, total, onPress }: { r: PRow; total: number; onPress?: () => void }) {
  const bond = r.asset.kind === "obbligazione";
  return (
    <Row
      onPress={onPress}
      title={<span className="t-headline">{r.asset.name}</span>}
      subtitle={<span className="tabular-nums">{r.qty.toLocaleString("it-IT")}{bond ? " nominale" : " pz"} · {r.valueEur != null ? formatEur(r.valueEur) : "senza prezzo"}{total > 0 && r.valueEur != null ? ` · ${((r.valueEur / total) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })}%` : ""}</span>}
      trailing={<Pill value={r.pnlEur} text={r.pnlPct != null ? pct(r.pnlPct) : r.pnlEur != null ? signed(r.pnlEur) : ""} />}
    />
  );
}

export function TradesSection({ trades, header }: { trades: ReturnType<typeof usePortfolio>["trades"]; header?: string }) {
  const { state, update } = useHub();
  const assets = new Map(state.portfolios.assets.map((a) => [a.id, a]));
  const pnames = new Map(state.portfolios.portfolios.map((p) => [p.id, p.name]));
  const sorted = [...trades].sort((a, b) => b.date.localeCompare(a.date));
  const remove = (id: string) => {
    update((s) => ({ ...s, portfolios: { ...s.portfolios, trades: s.portfolios.trades.filter((t) => t.id !== id) } }));
    toast("Movimento eliminato", Trash2);
  };
  return (
    <Section header={header} footer={sorted.length ? "Scorri a sinistra per eliminare un movimento." : undefined}>
      {sorted.map((t) => {
        const a = assets.get(t.assetId);
        const buy = t.side === "acquisto";
        return (
          <SwipeRow key={t.id} right={[{ label: "Elimina", color: "var(--ios-red)", icon: Trash2, onPress: () => remove(t.id) }]}>
            <Row
              title={<span><span className={buy ? "text-[#34c759]" : "text-ios-red"}>{buy ? "Acquisto" : "Vendita"}</span> · {a?.name ?? "?"}</span>}
              subtitle={`${new Date(t.date + "T12:00").toLocaleDateString("it-IT")} · ${pnames.get(t.portfolioId) ?? ""}${t.fees ? ` · comm. ${t.fees.toLocaleString("it-IT")}` : ""}`}
              value={<span className="tabular-nums text-ios-label">{t.qty.toLocaleString("it-IT")} × {t.price.toLocaleString("it-IT")}{a?.kind === "obbligazione" ? "%" : ` ${a?.currency ?? ""}`}</span>}
            />
          </SwipeRow>
        );
      })}
      {sorted.length === 0 && <div className="row-wrap"><Empty title="Nessun movimento" /></div>}
    </Section>
  );
}

function NumRow({ label, value, suffix, onChange, placeholder }: { label: string; value: number | null; suffix?: string; onChange: (n: number | null) => void; placeholder?: string }) {
  return (
    <label className="row flex items-center gap-3">
      <span className="flex-1">{label}</span>
      <input className="ios-field w-28 text-right tabular-nums" inputMode="decimal" placeholder={placeholder} defaultValue={value == null ? "" : value.toLocaleString("it-IT")}
        onBlur={(e) => { const raw = e.target.value.trim(); if (!raw) return onChange(null); const n = parseAmount(raw); if (Number.isFinite(n)) onChange(n); }} />
      {suffix && <span className="w-4 text-ios-label2">{suffix}</span>}
    </label>
  );
}

function Stime({ start }: { start: number }) {
  const { state, update } = useHub();
  const p = state.portfolios.projection;
  const [base, setBase] = useState<number | null>(null);
  const startValue = base ?? start;
  const setP = (patch: Partial<typeof p>) => update((s) => ({ ...s, portfolios: { ...s.portfolios, projection: { ...s.portfolios.projection, ...patch } } }));
  const series = useMemo(() => p.scenarios.map((sc) => ({ label: `${sc.label} ${sc.rate.toLocaleString("it-IT")}%`, values: project(startValue, p.monthly, sc.rate, p.years, p.inflation) })), [p, startValue]);
  const invested = useMemo(() => Array.from({ length: p.years + 1 }, (_, i) => startValue + p.monthly * 12 * i), [p.years, p.monthly, startValue]);
  return (
    <>
      <div className="m-card reused mx-4 mb-6 p-3"><ProjectionChart series={series} invested={invested} /></div>
      <Section header="Ipotesi" footer={`Valori ${p.inflation ? "in euro di oggi (già scontati per l'inflazione)" : "nominali"}, al lordo di tasse e costi. Partenza vuota = valore attuale.`}>
        <NumRow label="Capitale di partenza" value={base} placeholder={formatEur(start)} suffix="€" onChange={setBase} />
        <NumRow label="Versamento mensile" value={p.monthly} suffix="€" onChange={(n) => setP({ monthly: Math.max(0, n ?? 0) })} />
        <NumRow label="Anni" value={p.years} onChange={(n) => setP({ years: Math.max(1, Math.min(40, Math.round(n ?? 10))) })} />
        <NumRow label="Inflazione annua" value={p.inflation} suffix="%" onChange={(n) => setP({ inflation: n ?? 0 })} />
      </Section>
      <Section header="Rendimento annuo per scenario">
        {p.scenarios.map((sc, i) => (
          <NumRow key={sc.label} label={sc.label} value={sc.rate} suffix="%" onChange={(n) => setP({ scenarios: p.scenarios.map((x, j) => (j === i ? { ...x, rate: n ?? 0 } : x)) })} />
        ))}
      </Section>
    </>
  );
}
