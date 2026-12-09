"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/lib/store";
import { MODULES } from "@/modules/registry";
import Personalizza from "./Personalizza";

const FONT_SIZES = { normale: "16px", grande: "18px", "molto-grande": "21px" } as const;

function greeting(name: string) {
  const h = new Date().getHours();
  const base = h < 13 ? "Buongiorno" : h < 18 ? "Buon pomeriggio" : "Buonasera";
  return name ? `${base}, ${name}` : base;
}

export default function Dashboard() {
  const { state, ready } = useHub();
  const [open, setOpen] = useState(false);
  const [hello, setHello] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dipende dall'ora locale
    setHello(greeting(state.settings.userName));
  }, [state.settings.userName]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.settings.theme;
    root.style.fontSize = FONT_SIZES[state.settings.fontScale];
  }, [state.settings.theme, state.settings.fontScale]);

  if (!ready) return null;

  const visible = state.layout.filter((s) => s.visible && MODULES[s.id]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6">
      <header className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-[1.8em] font-semibold">{hello}</h1>
        <button className="btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
          ⚙️ Personalizza
        </button>
      </header>

      {visible.length === 0 ? (
        <p className="text-muted">Nessun riquadro visibile. Apri “Personalizza” per sceglierli.</p>
      ) : (
        <main className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {visible.map((slot) => {
            const mod = MODULES[slot.id];
            const { Component } = mod;
            return (
              <section
                key={slot.id}
                aria-labelledby={`t-${slot.id}`}
                className={`card ${slot.size === "grande" ? "lg:col-span-3" : ""}`}
              >
                <h2 id={`t-${slot.id}`} className="mb-3 flex items-center gap-2 text-[1.15em] font-semibold">
                  <span aria-hidden>{mod.icon}</span>
                  {mod.title}
                </h2>
                <Component />
              </section>
            );
          })}
        </main>
      )}

      {open && <Personalizza onClose={() => setOpen(false)} />}
    </div>
  );
}
