"use client";

import { useState, type FormEvent } from "react";
import { evaluate, formatNumber } from "@/lib/calc";

const KEYS = [
  ["7", "8", "9", "/"],
  ["4", "5", "6", "*"],
  ["1", "2", "3", "-"],
  ["0", ",", "%", "+"],
  ["(", ")", "^", "⌫"],
];

const LABELS: Record<string, string> = { "/": "÷", "*": "×", "^": "xʸ" };

export default function Calcolatrice() {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);

  function compute(e?: FormEvent) {
    e?.preventDefault();
    if (!expr.trim()) return;
    try {
      const r = formatNumber(evaluate(expr));
      setResult(r);
      setHistory((h) => [`${expr} = ${r}`, ...h].slice(0, 5));
    } catch (err) {
      setResult((err as Error).message);
    }
  }

  function press(k: string) {
    if (k === "⌫") setExpr((x) => x.slice(0, -1));
    else setExpr((x) => x + k);
  }

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={compute} className="flex gap-2">
        <input
          className="input flex-1 text-right tabular-nums"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          placeholder="Es. 1250*4,5%"
          aria-label="Espressione"
          inputMode="decimal"
        />
      </form>
      <div className="min-h-[1.6em] text-right text-[1.4em] font-semibold tabular-nums" aria-live="polite">
        {result !== null ? `= ${result}` : ""}
      </div>
      <div className="grid grid-cols-4 gap-1">
        {KEYS.flat().map((k) => (
          <button key={k} type="button" className="btn py-2" onClick={() => press(k)}>
            {LABELS[k] ?? k}
          </button>
        ))}
        <button type="button" className="btn col-span-2" onClick={() => { setExpr(""); setResult(null); }}>C</button>
        <button type="button" className="btn btn-primary col-span-2" onClick={() => compute()}>=</button>
      </div>
      {history.length > 0 && (
        <ul className="mt-1 text-[0.85em] text-muted">
          {history.map((h, i) => (
            <li key={i} className="truncate">{h}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
