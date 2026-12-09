"use client";

import Link from "next/link";
import { useHub } from "@/lib/store";
import TradingViewWidget from "@/components/markets/TradingViewWidget";

const DEFAULT_TAPE = [
  { proName: "FTSEMIB", title: "FTSE MIB" },
  { proName: "SP:SPX", title: "S&P 500" },
  { proName: "NASDAQ:NDX", title: "Nasdaq 100" },
  { proName: "TVC:IT10Y", title: "BTP 10A" },
  { proName: "FX:EURUSD", title: "EUR/USD" },
  { proName: "TVC:GOLD", title: "Oro" },
];

export default function Mercati() {
  const { state } = useHub();
  const wl = state.markets.watchlist;
  const symbols = wl.length ? wl.map((w) => ({ proName: w.symbol, title: w.label })) : DEFAULT_TAPE;

  return (
    <div className="flex flex-col gap-3">
      <TradingViewWidget
        name="ticker-tape"
        className="min-h-[46px]"
        config={{
          symbols,
          showSymbolLogo: true,
          isTransparent: true,
          displayMode: "adaptive",
          colorTheme: state.settings.theme === "scuro" ? "dark" : "light",
          locale: "it",
        }}
      />
      <Link href="/borsa" className="btn self-start">Apri l&apos;analisi tecnica</Link>
    </div>
  );
}
