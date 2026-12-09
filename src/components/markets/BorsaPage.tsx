"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import type { MarketsData } from "@/lib/types";
import TradingViewWidget from "./TradingViewWidget";

const INTERVALS = [
  ["1", "1 min"], ["5", "5 min"], ["15", "15 min"], ["60", "1 ora"], ["240", "4 ore"],
  ["D", "Giorno"], ["W", "Settimana"], ["M", "Mese"],
] as const;

// Codici "style" dei grafici TradingView
const STYLES = [
  ["1", "Candele"], ["0", "Barre"], ["2", "Linea"], ["3", "Area"], ["8", "Heikin-Ashi"],
  ["9", "Candele vuote"], ["10", "Baseline"], ["4", "Renko"], ["7", "Line break"], ["6", "Point & figure"],
] as const;

const STUDY_SETS: { id: string; label: string; studies: string[] }[] = [
  { id: "nessuno", label: "Nessun indicatore", studies: [] },
  { id: "tendenza", label: "Tendenza: medie mobili 50/200 + volumi", studies: ["STD;SMA", "STD;EMA", "STD;Volume"] },
  { id: "momentum", label: "Momentum: RSI + MACD", studies: ["STD;RSI", "STD;MACD"] },
  { id: "volatilita", label: "Volatilità: Bollinger + ATR", studies: ["STD;Bollinger_Bands", "STD;Average_True_Range"] },
  { id: "completo", label: "Completo: Bollinger, RSI, MACD, volumi", studies: ["STD;Bollinger_Bands", "STD;RSI", "STD;MACD", "STD;Volume"] },
];

const EXAMPLES = [
  ["FTSEMIB", "FTSE MIB"], ["MIL:ENI", "Eni"], ["MIL:ISP", "Intesa Sanpaolo"], ["NASDAQ:AAPL", "Apple"],
  ["SP:SPX", "S&P 500"], ["TVC:IT10Y", "BTP 10 anni (rendimento)"], ["TVC:DE10Y", "Bund 10 anni"], ["FX:EURUSD", "Euro/Dollaro"],
  ["TVC:GOLD", "Oro"], ["TVC:UKOIL", "Petrolio Brent"],
];

export default function BorsaPage() {
  const { state, update } = useHub();
  const m = state.markets;
  const [symbolInput, setSymbolInput] = useState("");
  const [labelInput, setLabelInput] = useState("");
  const [compare, setCompare] = useState<string[]>([]);
  const [studySet, setStudySet] = useState(() => STUDY_SETS.find((s) => s.studies.join() === m.studies.join())?.id ?? "nessuno");
  const dark = state.settings.theme === "scuro";

  const set = (p: Partial<MarketsData>) => update((s) => ({ ...s, markets: { ...s.markets, ...p } }));

  function add(e: FormEvent) {
    e.preventDefault();
    const sym = symbolInput.trim().toUpperCase().replace(/\s+/g, "");
    if (!sym) return;
    if (!m.watchlist.some((w) => w.symbol === sym)) {
      set({ watchlist: [...m.watchlist, { id: newId(), symbol: sym, label: labelInput.trim() || sym }], lastSymbol: sym });
    } else set({ lastSymbol: sym });
    setSymbolInput("");
    setLabelInput("");
  }

  const remove = (id: string) => set({ watchlist: m.watchlist.filter((w) => w.id !== id) });
  const toggleCompare = (sym: string) =>
    setCompare((c) => (c.includes(sym) ? c.filter((x) => x !== sym) : [...c, sym].slice(-3)));

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.8em] font-semibold">Borsa e analisi tecnica</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-auto" value={m.style} onChange={(e) => set({ style: e.target.value })} aria-label="Tipo di grafico">
            {STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className="input w-auto" value={m.interval} onChange={(e) => set({ interval: e.target.value })} aria-label="Intervallo">
            {INTERVALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select
            className="input w-auto"
            value={studySet}
            onChange={(e) => {
              setStudySet(e.target.value);
              set({ studies: STUDY_SETS.find((s) => s.id === e.target.value)?.studies ?? [] });
            }}
            aria-label="Indicatori"
          >
            {STUDY_SETS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="card overflow-hidden p-0" aria-label="Grafico">
          <TradingViewWidget
            name="advanced-chart"
            className="h-[72vh] min-h-[480px] w-full"
            config={{
              autosize: true,
              symbol: m.lastSymbol,
              interval: m.interval,
              timezone: "Europe/Rome",
              theme: dark ? "dark" : "light",
              style: m.style,
              locale: "it",
              allow_symbol_change: true,
              withdateranges: true,
              hide_side_toolbar: false,
              details: true,
              hotlist: false,
              calendar: false,
              studies: m.studies,
              compareSymbols: compare.map((symbol) => ({ symbol, position: "SameScale" })),
              support_host: "https://www.tradingview.com",
            }}
          />
        </section>

        <aside className="flex flex-col gap-4">
          <section className="card">
            <h2 className="mb-2 font-semibold">I miei titoli</h2>
            {m.watchlist.length === 0 ? (
              <p className="mb-2 text-muted">Aggiungi i titoli che segui per aprirli con un clic.</p>
            ) : (
              <ul className="mb-3 flex flex-col gap-1">
                {m.watchlist.map((w) => (
                  <li key={w.id} className={`flex items-center gap-1 rounded-lg ${m.lastSymbol === w.symbol ? "bg-hover" : ""}`}>
                    <button className="flex-1 truncate px-2 py-1.5 text-left" onClick={() => set({ lastSymbol: w.symbol })}>
                      <span className="font-medium">{w.label}</span>
                      <span className="ml-2 text-[0.8em] text-muted">{w.symbol}</span>
                    </button>
                    <button
                      className={`btn-icon ${compare.includes(w.symbol) ? "border-primary text-primary" : ""}`}
                      onClick={() => toggleCompare(w.symbol)}
                      aria-pressed={compare.includes(w.symbol)}
                      title="Confronta sul grafico"
                      aria-label={`Confronta ${w.label}`}
                    >⇄</button>
                    <button className="btn-icon" onClick={() => remove(w.id)} aria-label={`Togli ${w.label}`}>✕</button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={add} className="flex flex-col gap-2">
              <input className="input" placeholder="Simbolo, es. MIL:ENI" value={symbolInput} onChange={(e) => setSymbolInput(e.target.value)} aria-label="Simbolo" />
              <input className="input" placeholder="Nome (facoltativo)" value={labelInput} onChange={(e) => setLabelInput(e.target.value)} aria-label="Nome" />
              <button className="btn btn-primary">Aggiungi</button>
            </form>
            {compare.length > 0 && (
              <p className="mt-2 text-[0.9em] text-muted">In confronto: {compare.join(", ")}</p>
            )}
          </section>

          <section className="card">
            <h2 className="mb-2 font-semibold">Esempi di simboli</h2>
            <ul className="flex flex-wrap gap-1">
              {EXAMPLES.map(([sym, label]) => (
                <li key={sym}>
                  <button className="chip text-[0.85em]" onClick={() => { setSymbolInput(sym); setLabelInput(label); }} title={sym}>{label}</button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[0.85em] text-muted">
              Borsa di Milano: <code>MIL:</code> + sigla. USA: <code>NASDAQ:</code> o <code>NYSE:</code>. Puoi anche cercare direttamente dal nome del titolo in alto a sinistra nel grafico.
              Gli strumenti di disegno sono nella barra a sinistra del grafico.
            </p>
          </section>
        </aside>
      </div>
      <p className="text-[0.8em] text-muted">Grafici e dati forniti da TradingView. Alcune borse possono avere dati in ritardo.</p>
    </div>
  );
}
