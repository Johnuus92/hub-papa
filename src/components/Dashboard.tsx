"use client";

import TodayHero from "@/components/today/TodayHero";
import { useHub } from "@/lib/store";
import { MODULES } from "@/modules/registry";
import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";

export default function Dashboard() {
  const { state } = useHub();
  const shown = state.layout.filter((s) => s.visible && MODULES[s.id]);
  // i riquadri ancora vuoti (niente siti, squadre, portafogli…) non occupano spazio:
  // restano come piccoli inviti in fondo, e si aprono con un clic per aggiungere qualcosa
  const [opened, setOpened] = useState<string[]>([]);
  const isEmpty = (id: string) => !!MODULES[id].isEmpty?.(state) && !opened.includes(id);
  const visible = shown.filter((s) => !isEmpty(s.id));
  const empty = shown.filter((s) => isEmpty(s.id));

  return (
    <div className="page">
      <TodayHero />
      <header className="mt-10 mb-4 flex items-center justify-between gap-4">
        <h2 className="text-[1.4em] font-bold tracking-tight">I tuoi riquadri</h2>
        <Link href="/impostazioni#riquadri" className="btn" data-tour="personalizza">Personalizza</Link>
      </header>

      {shown.length === 0 ? (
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
                  <mod.icon size={19} className="text-primary" aria-hidden />
                  {mod.title}
                </h2>
                <Component />
              </section>
            );
          })}
        </main>
      )}

      {empty.length > 0 && (
        <section className="mt-6" aria-label="Riquadri da completare">
          <p className="mb-2 text-[0.9em] text-muted">Da completare: tocca per aggiungere quello che ti serve.</p>
          <div className="flex flex-wrap gap-2">
            {empty.map((slot) => (
              <button key={slot.id} className="flex items-center gap-2 rounded-full border border-dashed border-line px-3 py-1.5 hover:border-primary hover:bg-hover" onClick={() => setOpened((o) => [...o, slot.id])} title={MODULES[slot.id].description}>
                {(() => { const I = MODULES[slot.id].icon; return <I size={16} className="text-muted" aria-hidden />; })()} {MODULES[slot.id].title} <Plus size={14} className="text-muted" />
              </button>
            ))}
          </div>
        </section>
      )}

    </div>
  );
}
