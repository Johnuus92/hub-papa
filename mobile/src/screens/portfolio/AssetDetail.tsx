"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { useHub } from "@/lib/store";
import { formatEur, parseAmount, todayIso } from "@/lib/budget";
import { timeAgo } from "@/lib/fetcher";
import { usePortfolio } from "@/components/portfolio/usePortfolio";
import TradeForm from "@/components/portfolio/TradeForm";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { Empty, Row, Section } from "@m/ui/kit";
import { actionSheet, prompt, toast } from "@m/ui/overlays";
import { Pill, pct, signed, TradesSection } from "./Portfolios";

const num = (n: number, d = 2) => n.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d });
const KIND: Record<string, string> = { azione: "Azione", etf: "ETF", obbligazione: "Obbligazione", fondo: "Fondo", altro: "Altro" };

export default function AssetDetail({ route }: { route: Route }) {
  const { state, update } = useHub();
  const pd = state.portfolios;
  const pid = route.query.p && pd.portfolios.some((p) => p.id === route.query.p) ? route.query.p : "tutti";
  const [refresh, setRefresh] = useState(0);
  const { rows, trades } = usePortfolio(pid, refresh);
  const asset = pd.assets.find((a) => a.id === route.query.id);
  const r = rows.find((x) => x.asset.id === route.query.id);
  const [trading, setTrading] = useState<string | null>(null);
  if (!asset) return <Screen title="Titolo"><Empty title="Titolo non trovato" /></Screen>;
  const bond = asset.kind === "obbligazione";
  const unit = bond ? "%" : ` ${asset.currency}`;

  async function editPrice() {
    const v = await prompt({ title: "Prezzo manuale", message: bond ? "Prezzo in % del nominale, es. 98,75. Vuoto per toglierlo." : `Prezzo in ${asset!.currency}. Vuoto per toglierlo.`, value: asset!.manualPrice != null ? String(asset!.manualPrice).replace(".", ",") : "", ok: "Salva" });
    if (v == null) return;
    const n = v.trim() ? parseAmount(v) : NaN;
    update((s) => ({ ...s, portfolios: { ...s.portfolios, assets: s.portfolios.assets.map((a) => (a.id === asset!.id ? { ...a, manualPrice: Number.isFinite(n) && n > 0 ? n : null, manualPriceDate: Number.isFinite(n) && n > 0 ? todayIso() : null } : a)) } }));
    toast("Prezzo salvato");
  }
  async function editField(key: "name" | "symbol" | "isin", title: string) {
    const v = await prompt({ title, value: asset![key], ok: "Salva" });
    if (v == null) return;
    update((s) => ({ ...s, portfolios: { ...s.portfolios, assets: s.portfolios.assets.map((a) => (a.id === asset!.id ? { ...a, [key]: key === "name" ? v.trim() || a.name : v.trim().toUpperCase() } : a)) } }));
    if (key === "symbol") setRefresh((x) => x + 1);
  }
  function trade() {
    const list = pid !== "tutti" ? pd.portfolios.filter((p) => p.id === pid) : pd.portfolios;
    if (list.length === 1) return setTrading(list[0].id);
    actionSheet({ title: "In quale portafoglio?", actions: list.map((p) => ({ label: p.name, onPress: () => setTrading(p.id) })) });
  }
  const assetTrades = trades.filter((t) => t.assetId === asset.id);

  return (
    <Screen title={asset.name} onRefresh={async () => setRefresh((x) => x + 1)} right={<button className="tap px-2 text-tint" onClick={trade}>Movimento</button>}>
      <div className="px-4 pb-5 pt-2">
        <div className="t-sub text-ios-label2">{KIND[asset.kind]}{asset.symbol ? ` · ${asset.symbol}` : ""}</div>
        <div className="t-large tabular-nums">{r?.price != null ? `${num(r.price)}${unit}` : "Senza prezzo"}</div>
        {r && (
          <div className="mt-1 flex items-center gap-3">
            <Pill value={r.pnlEur} text={r.pnlPct != null ? pct(r.pnlPct) : ""} />
            <span className={`t-headline tabular-nums ${r.pnlEur != null && r.pnlEur < 0 ? "text-ios-red" : ""}`}>{r.pnlEur != null ? signed(r.pnlEur) : ""}</span>
          </div>
        )}
        {r?.priceSource && <div className="mt-1 t-foot text-ios-label2">{r.priceSource === "auto" ? "Prezzo automatico" : "Prezzo scritto a mano"}{r.priceTime ? ` · ${timeAgo(r.priceTime)}` : ""}</div>}
        {r?.error && <div className="mt-1 t-foot text-ios-orange">Prezzo automatico non disponibile: {r.error}</div>}
      </div>

      {r && (
        <Section header="Posizione">
          <Row title="Quantità" value={`${r.qty.toLocaleString("it-IT")}${bond ? " nominale" : ""}`} />
          <Row title="Prezzo medio di carico" value={`${num(r.avgCost)}${unit}`} />
          <Row title="Valore" value={r.valueEur != null ? formatEur(r.valueEur) : "—"} />
          <Row title="Investito" value={formatEur(r.costEur)} />
          <Row title="Oggi" value={r.dayEur != null ? signed(r.dayEur) : "—"} />
          {r.realized !== 0 && <Row title="Già realizzato" value={`${num(r.realized)}${bond ? " " + asset.currency : unit}`} />}
          {r.ytm != null && <Row title="Rendimento a scadenza" value={`${num(r.ytm)}%`} />}
        </Section>
      )}
      {asset.bond && (
        <Section header="Obbligazione">
          <Row title="Cedola annua lorda" value={`${num(asset.bond.coupon)}%`} />
          <Row title="Pagamenti all'anno" value={String(asset.bond.frequency)} />
          <Row title="Scadenza" value={new Date(asset.bond.maturity + "T12:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })} />
        </Section>
      )}
      <Section header="Dati del titolo" footer="Il simbolo (es. ENI.MI) serve per il prezzo automatico. Senza simbolo scrivi il prezzo a mano.">
        <Row title="Nome" value={asset.name} chevron onPress={() => editField("name", "Nome del titolo")} />
        <Row title="Simbolo" value={asset.symbol || "nessuno"} chevron onPress={() => editField("symbol", "Simbolo Yahoo")} />
        <Row title="ISIN" value={asset.isin || "—"} chevron onPress={() => editField("isin", "ISIN")} />
        <Row title="Valuta" value={asset.currency} />
        <Row title="Prezzo manuale" icon={Pencil} iconBg="#ff9500" value={asset.manualPrice != null ? `${num(asset.manualPrice)}${unit}` : "Scrivi"} chevron onPress={editPrice} />
      </Section>
      <TradesSection header="Movimenti" trades={assetTrades} />

      <Sheet open={!!trading} onClose={() => setTrading(null)} title="Nuovo movimento" left={<button onClick={() => setTrading(null)}>Chiudi</button>}>
        {trading && <div className="reused px-4 py-4"><TradeForm key={trading} portfolioId={trading} /></div>}
      </Sheet>
    </Screen>
  );
}
