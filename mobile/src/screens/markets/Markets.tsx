"use client";

import { useEffect, useState } from "react";
import { ChartCandlestick, Plus, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { EXCHANGES, isOpen } from "@/lib/exchanges";
import TradingViewWidget from "@/components/markets/TradingViewWidget";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, Empty, Row, Section } from "@m/ui/kit";
import { SwipeRow, toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";
import { EXAMPLES } from "./shared";

/** Borsa come l'app Azioni: borse aperte, prezzi che scorrono e i titoli seguiti; un tocco apre il grafico. */
export default function Markets() {
  const { state, update } = useHub();
  const nav = useNav();
  const wl = state.markets.watchlist;
  const [now, setNow] = useState<Date | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ora corrente
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const tape = (wl.length ? wl.map((w) => ({ proName: w.symbol, title: w.label })) : EXAMPLES.slice(0, 6).map(([proName, title]) => ({ proName, title })));
  const open = (symbol: string) => {
    update((s) => ({ ...s, markets: { ...s.markets, lastSymbol: symbol } }));
    nav.push(`/borsa/titolo?s=${encodeURIComponent(symbol)}`);
  };

  return (
    <Screen title="Borsa" large right={<BarButton icon={Plus} label="Aggiungi titolo" onPress={() => setAdding(true)} />}>
      {now && (
        <div className="snap-x mb-4 gap-2 px-4">
          {EXCHANGES.map((ex) => {
            const on = isOpen(ex, now);
            return (
              <span key={ex.name} className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-ios-cell px-3 py-1.5 t-sub">
                <span className={`h-2 w-2 rounded-full ${on ? "bg-[#34c759]" : "bg-ios-gray"}`} />
                <span className={on ? "font-medium" : "text-ios-label2"}>{ex.name}</span>
                <span className="sr-only">{on ? "aperta" : "chiusa"}</span>
              </span>
            );
          })}
        </div>
      )}
      <div className="m-card mb-8 overflow-hidden">
        <TradingViewWidget name="ticker-tape" className="min-h-[46px]" config={{ symbols: tape, showSymbolLogo: true, isTransparent: true, displayMode: "compact", colorTheme: state.settings.theme === "scuro" ? "dark" : "light", locale: "it" }} />
      </div>

      <Section header="I miei titoli" footer={wl.length ? "Tocca un titolo per il grafico completo. Scorri a sinistra per toglierlo." : undefined}>
        {wl.map((w) => (
          <SwipeRow key={w.id} right={[{ label: "Togli", color: "var(--ios-red)", icon: Trash2, onPress: () => update((s) => ({ ...s, markets: { ...s.markets, watchlist: s.markets.watchlist.filter((x) => x.id !== w.id) } })) }]}>
            <Row title={<span className="t-headline">{w.label}</span>} subtitle={w.symbol} chevron onPress={() => open(w.symbol)} />
          </SwipeRow>
        ))}
        {wl.length === 0 && (
          <div className="row-wrap">
            <Empty icon={ChartCandlestick} title="Nessun titolo" text="Aggiungi i titoli che segui per aprirli con un tocco." action={<button className="btn-tinted" onClick={() => setAdding(true)}><Plus size={16} /> Aggiungi</button>} />
          </div>
        )}
      </Section>
      <Section>
        <Row title="Apri il grafico completo" subtitle={state.markets.lastSymbol} icon={ChartCandlestick} iconBg="#5856d6" chevron onPress={() => open(state.markets.lastSymbol)} />
      </Section>
      <p className="px-8 text-center t-foot text-ios-label2">Grafici e dati forniti da TradingView. Alcune borse possono avere dati in ritardo.</p>
      <AddSymbol open={adding} onClose={() => setAdding(false)} onAdded={(s) => toast(`Aggiunto ${s}`)} />
    </Screen>
  );
}

function AddSymbol({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (s: string) => void }) {
  const { state, update } = useHub();
  const [sym, setSym] = useState("");
  const [label, setLabel] = useState("");
  const add = (symbol: string, name: string) => {
    const s = symbol.trim().toUpperCase().replace(/\s+/g, "");
    if (!s) return;
    update((st) => (st.markets.watchlist.some((w) => w.symbol === s) ? st : { ...st, markets: { ...st.markets, watchlist: [...st.markets.watchlist, { id: newId(), symbol: s, label: name.trim() || s }], lastSymbol: s } }));
    setSym("");
    setLabel("");
    onAdded(name || s);
    onClose();
  };
  const have = new Set(state.markets.watchlist.map((w) => w.symbol));
  return (
    <Sheet open={open} onClose={onClose} title="Aggiungi titolo" left={<button onClick={onClose}>Annulla</button>} right={<button className="font-semibold disabled:opacity-40" disabled={!sym.trim()} onClick={() => add(sym, label)}>Aggiungi</button>}>
      <div className="pt-4">
        <Section footer="Borsa di Milano: MIL: + sigla (es. MIL:ENI). USA: NASDAQ: o NYSE:. Indici e materie prime: vedi gli esempi.">
          <input className="row ios-field" placeholder="Simbolo, es. MIL:ENI" autoCapitalize="characters" value={sym} onChange={(e) => setSym(e.target.value)} />
          <input className="row ios-field" placeholder="Nome (facoltativo)" value={label} onChange={(e) => setLabel(e.target.value)} />
        </Section>
        <Section header="Esempi">
          {EXAMPLES.map(([s, l]) => (
            <Row key={s} title={l} subtitle={s} disabled={have.has(s)} trailing={have.has(s) ? <span className="t-sub text-ios-label2">Già presente</span> : <Plus size={20} className="text-tint" />} onPress={() => add(s, l)} />
          ))}
        </Section>
      </div>
    </Sheet>
  );
}
