"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EXCHANGES, isOpen } from "@/lib/exchanges";
import { useHub } from "@/lib/store";
import TradingViewWidget from "@/components/markets/TradingViewWidget";

const DEFAULT_TAPE = [
  { proName: "INDEX:FTSEMIB", title: "FTSE MIB" },
  { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
  { proName: "FOREXCOM:NSXUSD", title: "Nasdaq 100" },
  { proName: "TVC:IT10Y", title: "BTP 10A" },
  { proName: "FX:EURUSD", title: "EUR/USD" },
  { proName: "TVC:GOLD", title: "Oro" },
];

export default function Mercati() {
  const { state } = useHub();
  const wl = state.markets.watchlist;
  const symbols = wl.length ? wl.map((w) => ({ proName: w.symbol, title: w.label })) : DEFAULT_TAPE;
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ora corrente solo lato client
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {now && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1" aria-label="Borse">
          {EXCHANGES.map((ex) => {
            const open = isOpen(ex, now);
            return (
              <li key={ex.name} className="flex items-center gap-2 whitespace-nowrap" title={open ? "Aperta" : "Chiusa"}>
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${open ? "bg-green-600" : "bg-gray-400"}`} aria-hidden />
                <span className={open ? "font-medium" : "text-muted"}>{ex.name}</span>
                <span className="sr-only">{open ? "aperta" : "chiusa"}</span>
              </li>
            );
          })}
        </ul>
      )}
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
