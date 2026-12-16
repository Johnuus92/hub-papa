"use client";

import { useState } from "react";
import { GitCompareArrows } from "lucide-react";
import { useHub } from "@/lib/store";
import type { MarketsData } from "@/lib/types";
import TradingViewWidget from "@/components/markets/TradingViewWidget";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, Row, Section } from "@m/ui/kit";
import { INTERVALS, STUDY_SETS, STYLES } from "./shared";
import { Check } from "lucide-react";

/** Grafico completo (analisi tecnica TradingView) a tutto schermo, con intervallo, tipo e indicatori in basso. */
export default function Symbol({ route }: { route: Route }) {
  const { state, update } = useHub();
  const m = state.markets;
  const symbol = route.query.s || m.lastSymbol;
  const w = m.watchlist.find((x) => x.symbol === symbol);
  const [compare, setCompare] = useState<string[]>([]);
  const [picker, setPicker] = useState(false);
  const studySet = STUDY_SETS.find((s) => s.studies.join() === m.studies.join())?.id ?? "nessuno";
  const set = (p: Partial<MarketsData>) => update((s) => ({ ...s, markets: { ...s.markets, ...p } }));
  const dark = state.settings.theme === "scuro";

  return (
    <Screen
      title={w?.label ?? symbol}
      fixed
      right={m.watchlist.length > 1 ? <BarButton icon={GitCompareArrows} label="Confronta" onPress={() => setPicker(true)} badge={compare.length} /> : undefined}
      toolbar={
        <>
          <Pick label="Intervallo" value={m.interval} options={INTERVALS} onChange={(v) => set({ interval: v })} />
          <Pick label="Tipo" value={m.style} options={STYLES} onChange={(v) => set({ style: v })} />
          <Pick label="Indicatori" value={studySet} options={STUDY_SETS.map((s) => [s.id, s.label] as const)} onChange={(v) => set({ studies: STUDY_SETS.find((s) => s.id === v)?.studies ?? [] })} />
        </>
      }
    >
      <TradingViewWidget
        name="advanced-chart"
        className="h-full w-full"
        config={{
          autosize: true,
          symbol,
          interval: m.interval,
          timezone: "Europe/Rome",
          theme: dark ? "dark" : "light",
          style: m.style,
          locale: "it",
          allow_symbol_change: true,
          withdateranges: true,
          hide_side_toolbar: true,
          details: false,
          hotlist: false,
          calendar: false,
          studies: m.studies,
          compareSymbols: compare.map((s) => ({ symbol: s, position: "SameScale" })),
          support_host: "https://www.tradingview.com",
        }}
      />
      <Sheet open={picker} onClose={() => setPicker(false)} detent="medium" title="Confronta con" right={<button className="font-semibold" onClick={() => setPicker(false)}>Fine</button>}>
        <div className="pt-3">
          <Section footer="Fino a 3 titoli sullo stesso grafico.">
            {m.watchlist
              .filter((x) => x.symbol !== symbol)
              .map((x) => (
                <Row key={x.id} title={x.label} subtitle={x.symbol} trailing={compare.includes(x.symbol) ? <Check size={22} className="text-tint" /> : null} onPress={() => setCompare((c) => (c.includes(x.symbol) ? c.filter((y) => y !== x.symbol) : [...c, x.symbol].slice(-3)))} />
              ))}
          </Section>
        </div>
      </Sheet>
    </Screen>
  );
}

/** Menu a tendina nativo nella barra in basso. */
function Pick({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (v: string) => void }) {
  const cur = options.find(([v]) => v === value)?.[1] ?? label;
  return (
    <label className="relative flex min-w-0 flex-1 flex-col items-center px-1 text-tint">
      <span className="t-cap2 text-ios-label2">{label}</span>
      <span className="max-w-full truncate t-sub font-semibold">{cur.split(":")[0]}</span>
      <select className="absolute inset-0 opacity-0" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
