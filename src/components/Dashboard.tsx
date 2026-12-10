"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/lib/store";
import { MODULES } from "@/modules/registry";
import Link from "next/link";

function greeting(name: string) {
  const h = new Date().getHours();
  const base = h < 13 ? "Buongiorno" : h < 18 ? "Buon pomeriggio" : "Buonasera";
  return name ? `${base}, ${name}` : base;
}

export default function Dashboard() {
  const { state } = useHub();
  const [hello, setHello] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dipende dall'ora locale
    setHello(greeting(state.settings.userName));
  }, [state.settings.userName]);


  const visible = state.layout.filter((s) => s.visible && MODULES[s.id]);

  return (
    <div className="page">
      <header className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-[1.8em] font-semibold">{hello}</h1>
        <Link href="/impostazioni#riquadri" className="btn">⚙️ Personalizza la pagina</Link>
      </header>

      {visible.length === 0 ? (
        <p className="text-muted">Nessun riquadro visibile. Sceglili in Impostazioni › Pagina iniziale.</p>
      ) : (
        <main className="grid grid-flow-row-dense grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((slot) => {
            const mod = MODULES[slot.id];
            const { Component } = mod;
            return (
              <section
                key={slot.id}
                aria-labelledby={`t-${slot.id}`}
                className={`card ${slot.size === "grande" ? "lg:col-span-2" : ""}`}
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

    </div>
  );
}
