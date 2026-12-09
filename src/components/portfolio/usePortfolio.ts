"use client";

import { useMemo } from "react";
import { useHub } from "@/lib/store";
import { useMultiJson } from "@/lib/fetcher";
import { lineValue, positions, upcomingCoupons, yieldToMaturity, type Position } from "@/lib/finance";

interface Quote {
  price: number;
  prevClose: number | null;
  currency: string;
  time: string | null;
}
interface QuotesResp {
  quotes: Record<string, Quote>;
  errors: Record<string, string>;
}

export interface Row extends Position {
  price: number | null; // valuta del titolo (% per obbligazioni)
  priceSource: "auto" | "manuale" | null;
  priceTime: string | null;
  fx: number; // EUR per 1 unità di valuta
  valueEur: number | null;
  costEur: number;
  pnlEur: number | null;
  pnlPct: number | null;
  dayEur: number | null;
  ytm: number | null;
  error: string | null;
}

/** Valuta → simbolo Yahoo del cambio (quante unità di valuta per 1 EUR). */
const fxSymbol = (c: string) => `EUR${c === "GBp" ? "GBP" : c}=X`;

export function usePortfolio(portfolioId: string | "tutti", refresh = 0) {
  const { state } = useHub();
  const { assets, trades } = state.portfolios;
  const tr = useMemo(() => (portfolioId === "tutti" ? trades : trades.filter((t) => t.portfolioId === portfolioId)), [trades, portfolioId]);
  const pos = useMemo(() => positions(assets, tr).filter((p) => p.qty > 1e-9), [assets, tr]);

  const symbols = useMemo(() => {
    const s = new Set<string>();
    for (const p of pos) {
      if (p.asset.symbol) s.add(p.asset.symbol);
      if (p.asset.currency !== "EUR") s.add(fxSymbol(p.asset.currency));
    }
    return [...s].sort();
  }, [pos]);

  const entries = useMemo(() => (symbols.length ? [{ key: "q", url: `/api/quotes?symbols=${encodeURIComponent(symbols.join(","))}` }] : []), [symbols]);
  const { results, loading, errors } = useMultiJson<QuotesResp>(entries, refresh);
  const q = results.q;

  const rows: Row[] = pos.map((p) => {
    const a = p.asset;
    const auto = a.symbol ? q?.quotes[a.symbol] : undefined;
    let price: number | null = null;
    let src: Row["priceSource"] = null;
    let time: string | null = null;
    if (auto) {
      price = auto.currency === "GBp" ? auto.price / 100 : auto.price;
      src = "auto";
      time = auto.time;
    } else if (a.manualPrice != null) {
      price = a.manualPrice;
      src = "manuale";
      time = a.manualPriceDate;
    }
    const fxQ = a.currency === "EUR" ? 1 : q?.quotes[fxSymbol(a.currency)]?.price;
    const fx = a.currency === "EUR" ? 1 : fxQ ? 1 / fxQ : NaN;
    const valueEur = price != null && Number.isFinite(fx) ? lineValue(a, p.qty, price) * fx : null;
    const costEur = Number.isFinite(fx) ? p.costBasis * fx : p.costBasis;
    const pnlEur = valueEur != null ? valueEur - costEur : null;
    const prev = auto?.prevClose != null ? (auto.currency === "GBp" ? auto.prevClose / 100 : auto.prevClose) : null;
    const dayEur = auto && prev != null && price != null && Number.isFinite(fx) ? lineValue(a, p.qty, price - prev) * fx : null;
    return {
      ...p,
      price,
      priceSource: src,
      priceTime: time,
      fx,
      valueEur,
      costEur,
      pnlEur,
      pnlPct: pnlEur != null && costEur > 0 ? (pnlEur / costEur) * 100 : null,
      dayEur,
      ytm: a.bond && price != null ? yieldToMaturity(a.bond, price) : null,
      error: a.symbol && !auto ? q?.errors[a.symbol] ?? errors.q ?? null : null,
    };
  });

  const total = rows.reduce((s, r) => s + (r.valueEur ?? 0), 0);
  const cost = rows.reduce((s, r) => s + r.costEur, 0);
  const day = rows.reduce((s, r) => s + (r.dayEur ?? 0), 0);
  const coupons = rows
    .filter((r) => r.asset.bond)
    .flatMap((r) => upcomingCoupons(r.asset.bond!, r.qty).map((c) => ({ ...c, asset: r.asset, amountEur: c.amount * (Number.isFinite(r.fx) ? r.fx : 1) })))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const realized = positions(assets, tr).reduce((s, p) => s + p.realized, 0);

  return {
    rows,
    loading,
    trades: tr,
    totals: {
      value: total,
      cost,
      pnl: total - cost,
      pnlPct: cost > 0 ? ((total - cost) / cost) * 100 : null,
      day,
      coupons12: coupons.reduce((s, c) => s + c.amountEur, 0),
      realized,
      missing: rows.filter((r) => r.valueEur == null).length,
    },
    coupons,
  };
}
