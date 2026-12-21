"use client";

import { useEffect, useState } from "react";
import { Calculator, X } from "lucide-react";
import CalcPanel from "./CalcPanel";

const EVENT = "hub:calcolatrice";
/** Apre (o chiude) la calcolatrice sovrapposta, da qualsiasi punto dell'hub. */
export const toggleCalculator = () => window.dispatchEvent(new Event(EVENT));

export default function CalcOverlay() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const t = () => setOpen((o) => !o);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener(EVENT, t);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener(EVENT, t);
      window.removeEventListener("keydown", key);
    };
  }, []);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-label="Calcolatrice"
      className="hub-pop fixed right-4 top-16 z-50 flex max-h-[calc(100vh-5rem)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-background text-foreground shadow-[var(--shadow-popover)]"
    >
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <Calculator size={17} className="text-accent" />
        <h2 className="flex-1 font-semibold">Calcolatrice</h2>
        <button onClick={() => setOpen(false)} aria-label="Chiudi la calcolatrice" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-hover">
          <X size={17} />
        </button>
      </div>
      <div className="overflow-y-auto p-3">
        <CalcPanel autoFocus />
      </div>
    </div>
  );
}
