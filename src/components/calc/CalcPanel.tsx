"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Copy, Pin, X } from "lucide-react";
import { evaluate, formatNumber } from "@/lib/calc";

const KEYS = [
  ["7", "8", "9", "/"],
  ["4", "5", "6", "*"],
  ["1", "2", "3", "-"],
  ["0", ",", "%", "+"],
  ["(", ")", "^", "⌫"],
];
const LABELS: Record<string, string> = { "/": "÷", "*": "×", "^": "xʸ" };
const SAVED_KEY = "hub:calc:salvati";
const HIST_KEY = "hub:calc:storia";

interface Saved {
  value: string; // numero «grezzo» con la virgola, senza separatori delle migliaia
  note: string;
}

/** Numero da copiare: con la virgola e senza punti delle migliaia, così si incolla bene anche in Excel o nella banca. */
const plain = (n: number) => String(Math.round(n * 1e10) / 1e10).replace(".", ",");

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function CalcPanel({ autoFocus }: { autoFocus?: boolean }) {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState<{ n: number; text: string } | null>(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<{ expr: string; n: number }[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura iniziale dal browser
    setSaved(load(SAVED_KEY, []));
    setHistory(load(HIST_KEY, []));
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  const persistSaved = (s: Saved[]) => {
    setSaved(s);
    localStorage.setItem(SAVED_KEY, JSON.stringify(s));
  };

  function compute(e?: FormEvent) {
    e?.preventDefault();
    if (!expr.trim()) return;
    try {
      const n = evaluate(expr);
      setResult({ n, text: formatNumber(n) });
      setError("");
      const h = [{ expr, n }, ...history.filter((x) => x.expr !== expr)].slice(0, 8);
      setHistory(h);
      localStorage.setItem(HIST_KEY, JSON.stringify(h));
    } catch (err) {
      setResult(null);
      setError((err as Error).message);
    }
  }

  function press(k: string) {
    setError("");
    if (k === "⌫") setExpr((x) => x.slice(0, -1));
    else setExpr((x) => x + k);
    input.current?.focus();
  }

  async function copy(n: number) {
    const v = plain(n);
    try {
      await navigator.clipboard.writeText(v);
    } catch {
      /* appunti non disponibili: resta comunque tra i salvati */
    }
    setCopied(v);
    setTimeout(() => setCopied((c) => (c === v ? null : c)), 1500);
  }

  const save = (n: number, note = "") => {
    const v = plain(n);
    if (!saved.some((s) => s.value === v)) persistSaved([{ value: v, note }, ...saved].slice(0, 20));
  };

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={compute} className="flex gap-2">
        <input
          ref={input}
          className="input flex-1 text-right tabular-nums"
          value={expr}
          onChange={(e) => {
            setExpr(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => e.key === "Escape" && expr && (e.stopPropagation(), setExpr(""))}
          placeholder="Es. 1250*4,5%"
          aria-label="Espressione"
          inputMode="decimal"
        />
      </form>
      <div className="flex min-h-[2.2em] items-center justify-end gap-1" aria-live="polite">
        {error ? (
          <span className="text-[0.9em] text-red-600">{error}</span>
        ) : result ? (
          <>
            <span className="flex-1 truncate text-right text-[1.4em] font-semibold tabular-nums">= {result.text}</span>
            <IconBtn label={copied === plain(result.n) ? "Copiato" : "Copia il risultato"} onClick={() => copy(result.n)}>
              {copied === plain(result.n) ? <Check size={16} className="text-green-600" /> : <Copy size={16} />}
            </IconBtn>
            <IconBtn label="Salva il numero" onClick={() => save(result.n)}>
              <Pin size={16} />
            </IconBtn>
          </>
        ) : null}
      </div>
      <div className="grid grid-cols-4 gap-1">
        {KEYS.flat().map((k) => (
          <button key={k} type="button" className="btn py-2" onClick={() => press(k)}>
            {LABELS[k] ?? k}
          </button>
        ))}
        <button type="button" className="btn col-span-2" onClick={() => { setExpr(""); setResult(null); setError(""); }}>C</button>
        <button type="button" className="btn btn-primary col-span-2" onClick={() => compute()}>=</button>
      </div>

      {saved.length > 0 && (
        <section className="mt-1">
          <h3 className="mb-1 text-[0.8em] font-semibold uppercase tracking-wide text-muted">Numeri salvati</h3>
          <ul className="flex flex-col gap-1">
            {saved.map((s, i) => (
              <li key={s.value} className="flex items-center gap-1 rounded-lg bg-hover/60 px-2 py-1">
                <button className="font-semibold tabular-nums hover:underline" title="Inserisci nel calcolo" onClick={() => press(s.value)}>
                  {s.value}
                </button>
                <input
                  className="min-w-0 flex-1 bg-transparent text-[0.85em] text-muted outline-none"
                  placeholder="nota (es. rata mutuo)"
                  value={s.note}
                  onChange={(e) => persistSaved(saved.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                  aria-label="Nota del numero salvato"
                />
                <IconBtn label="Copia" onClick={() => copy(Number(s.value.replace(",", ".")))}>
                  {copied === s.value ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                </IconBtn>
                <IconBtn label="Togli" onClick={() => persistSaved(saved.filter((_, j) => j !== i))}>
                  <X size={14} />
                </IconBtn>
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.length > 0 && (
        <section>
          <h3 className="mb-1 text-[0.8em] font-semibold uppercase tracking-wide text-muted">Ultimi calcoli</h3>
          <ul className="flex flex-col text-[0.88em]">
            {history.map((h) => (
              <li key={h.expr} className="group flex items-center gap-1">
                <button className="min-w-0 flex-1 truncate text-left text-muted hover:text-foreground" title="Riprendi questo calcolo" onClick={() => { setExpr(h.expr); setResult({ n: h.n, text: formatNumber(h.n) }); }}>
                  {h.expr} = <b className="text-foreground">{formatNumber(h.n)}</b>
                </button>
                <IconBtn label="Copia" onClick={() => copy(h.n)}>
                  {copied === plain(h.n) ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                </IconBtn>
                <IconBtn label="Salva" onClick={() => save(h.n, h.expr)}>
                  <Pin size={14} />
                </IconBtn>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-foreground">
      {children}
    </button>
  );
}
