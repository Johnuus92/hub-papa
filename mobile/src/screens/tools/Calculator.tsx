"use client";

import { useEffect, useState } from "react";
import { Copy, History, Pin, Trash2 } from "lucide-react";
import { evaluate, formatNumber } from "@/lib/calc";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, Empty, Row, Section } from "@m/ui/kit";
import { SwipeRow, toast } from "@m/ui/overlays";

const HIST_KEY = "hub:calc:storia";
const SAVED_KEY = "hub:calc:salvati";
const load = <T,>(k: string, f: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return f; } };
const plain = (n: number) => String(Math.round(n * 1e10) / 1e10).replace(".", ",");
const LABEL: Record<string, string> = { "/": "÷", "*": "×", "-": "−", "+": "+", "^": "xʸ" };
const OPS = new Set(["/", "*", "-", "+"]);

/** Calcolatrice in stile iPhone, con le operazioni scritte per intero e la cronologia (anche percentuali e parentesi). */
export default function Calculator() {
  const [expr, setExpr] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [hist, setHist] = useState<{ expr: string; n: number }[]>([]);
  const [saved, setSaved] = useState<{ value: string; note: string }[]>([]);
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura dal telefono
    setHist(load(HIST_KEY, [])); setSaved(load(SAVED_KEY, []));
  }, []);
  let preview: number | null = null;
  try { if (expr && /[-+*/%^]/.test(expr.slice(1))) preview = evaluate(expr); } catch { preview = null; }
  const press = (k: string) => {
    navigator.vibrate?.(5);
    if (k === "AC") { setExpr(""); setShown(null); return; }
    if (k === "⌫") { setExpr((e) => e.slice(0, -1)); setShown(null); return; }
    if (k === "=") {
      if (!expr) return;
      try {
        const n = evaluate(expr);
        const h = [{ expr, n }, ...hist.filter((x) => x.expr !== expr)].slice(0, 30);
        setHist(h); localStorage.setItem(HIST_KEY, JSON.stringify(h));
        setShown(expr);
        setExpr(plain(n));
      } catch (e) { toast((e as Error).message || "Operazione non valida"); }
      return;
    }
    if (k === "()") {
      const open = (expr.match(/\(/g) ?? []).length - (expr.match(/\)/g) ?? []).length;
      const last = expr.slice(-1);
      setExpr(expr + (open > 0 && /[\d),%]/.test(last) ? ")" : "("));
      return;
    }
    setShown(null);
    setExpr((e) => (OPS.has(k) && OPS.has(e.slice(-1)) ? e.slice(0, -1) + k : e + k));
  };
  const display = expr ? expr.replace(/[/*-]/g, (c) => LABEL[c]) : "0";
  const key = (k: string, kind: "num" | "op" | "fn" = "num", wide = false) => (
    <button key={k} onClick={() => press(k)} aria-label={k === "⌫" ? "Cancella" : k === "AC" ? "Azzera" : LABEL[k] ?? k}
      className={`flex aspect-square w-full items-center justify-center rounded-full text-[1.9rem] font-normal transition-[filter] active:brightness-150 ${wide ? "col-span-2 justify-start pl-7" : ""} ${kind === "op" ? "bg-[#ff9f0a] text-white" : kind === "fn" ? "bg-[#a5a5a5] text-black" : "bg-[#333] text-white"}`}>
      {LABEL[k] ?? k}
    </button>
  );
  const copy = (v: string) => { void navigator.clipboard.writeText(v); toast("Copiato", Copy); };
  const pin = () => {
    const v = plain(evaluate(expr || "0"));
    if (saved.some((s) => s.value === v)) return;
    const s = [{ value: v, note: "" }, ...saved].slice(0, 20);
    setSaved(s); localStorage.setItem(SAVED_KEY, JSON.stringify(s));
    toast("Numero salvato", Pin);
  };
  return (
    <Screen title="Calcolatrice" fixed right={<BarButton icon={History} label="Cronologia" onPress={() => setSheet(true)} />}>
      <div className="flex h-full flex-col justify-end bg-black px-4 pb-4 text-white" data-theme="scuro">
        <div className="flex min-h-[6rem] flex-1 flex-col items-end justify-end overflow-hidden px-2 pb-2" onClick={() => expr && copy(expr)}>
          {shown && <p className="truncate text-[1.4rem] text-white/50">{shown.replace(/[/*-]/g, (c) => LABEL[c])}</p>}
          {!shown && preview != null && <p className="text-[1.4rem] text-white/50">= {formatNumber(preview)}</p>}
          <p className="w-full break-all text-right font-light leading-none tabular-nums" style={{ fontSize: display.length > 8 ? `${Math.max(2, 4.6 - (display.length - 8) * 0.26)}rem` : "4.6rem" }}>{shown ? formatNumber(evaluate(expr)) : display}</p>
        </div>
        <div className="mb-3 flex justify-end gap-3 text-[0.9rem] text-[#ff9f0a]">
          <button onClick={pin}>Salva il risultato</button>
        </div>
        <div className="mx-auto grid w-full grid-cols-4 gap-3" style={{ maxWidth: "min(24rem, calc((100dvh - var(--safe-top) - var(--tabbar-h) - 44px - 15rem) * 0.85))" }}>
          {key(expr ? "⌫" : "AC", "fn")}{key("()", "fn")}{key("%", "fn")}{key("/", "op")}
          {key("7")}{key("8")}{key("9")}{key("*", "op")}
          {key("4")}{key("5")}{key("6")}{key("-", "op")}
          {key("1")}{key("2")}{key("3")}{key("+", "op")}
          {key("^", "fn")}{key("0")}{key(",")}{key("=", "op")}
        </div>
      </div>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Cronologia" right={<button className="font-semibold" onClick={() => setSheet(false)}>Fine</button>}>
        <div className="pt-4">
          {saved.length > 0 && (
            <Section header="Numeri salvati" footer="Tocca per usarlo; scorri a sinistra per toglierlo.">
              {saved.map((s, i) => (
                <SwipeRow key={s.value} right={[{ label: "Togli", color: "var(--ios-red)", icon: Trash2, onPress: () => { const n = saved.filter((_, j) => j !== i); setSaved(n); localStorage.setItem(SAVED_KEY, JSON.stringify(n)); } }]}>
                  <Row title={<span className="tabular-nums">{s.value}</span>} subtitle={s.note || undefined} trailing={<button className="p-1 text-tint" aria-label="Copia" onClick={(e) => { e.stopPropagation(); copy(s.value); }}><Copy size={18} /></button>} onPress={() => { setExpr((e) => e + s.value); setSheet(false); }} />
                </SwipeRow>
              ))}
            </Section>
          )}
          <Section header="Ultimi calcoli">
            {hist.map((h) => <Row key={h.expr} title={<span className="tabular-nums">{formatNumber(h.n)}</span>} subtitle={h.expr.replace(/[/*-]/g, (c) => LABEL[c])} onPress={() => { setExpr(h.expr); setShown(null); setSheet(false); }} />)}
            {!hist.length && <div className="row-wrap"><Empty title="Nessun calcolo" /></div>}
          </Section>
          {hist.length > 0 && <Section><Row destructive title="Cancella la cronologia" onPress={() => { setHist([]); localStorage.removeItem(HIST_KEY); }} /></Section>}
        </div>
      </Sheet>
    </Screen>
  );
}
