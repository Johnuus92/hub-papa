"use client";

import { useRouter } from "next/navigation";
import { Play, RotateCcw, Sparkles } from "lucide-react";
import { useHub } from "@/lib/store";
import { TIPS, TOURS } from "@/lib/tour";
import { queueTour, startTour } from "@/components/tour/Tour";

/** Impostazioni › Guida: fumetti accesi o spenti, e ogni giro da rivedere quando si vuole. */
export default function GuideSettings() {
  const { state, update } = useHub();
  const router = useRouter();
  const seen = new Set(state.settings.tourSeen ?? []);
  const since = state.settings.tourSince;
  const hidden = new Set(state.settings.hiddenNav ?? []);
  const tours = TOURS.filter((t) => !t.nav || !hidden.has(t.nav));

  const replay = (id: string, path?: string) => {
    if (!path || path === window.location.pathname) return startTour(id);
    queueTour(id, path);
    // la scheda partita ha bisogno di una partita: il giro parte quando ne apri una
    if (path === "/sport/partita") return router.push("/sport");
    router.push(path);
  };

  return (
    <>
      <p className="text-muted">
        I fumetti si accendono la prima volta che apri una sezione e ti mostrano a cosa serve ogni cosa. Quando aggiungiamo qualcosa di nuovo,
        nel menu compare un pallino accanto alla sezione.
      </p>
      <label className="flex items-center gap-3">
        <input type="checkbox" checked={!state.settings.tourOff} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, tourOff: !e.target.checked } }))} />
        Mostra i fumetti quando apro una sezione per la prima volta
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => replay("benvenuto", "/")}>
          <Play size={16} /> Rifai il giro di benvenuto
        </button>
        <button className="btn" onClick={() => update((s) => ({ ...s, settings: { ...s.settings, tourSeen: [], tourOff: false } }))}>
          <RotateCcw size={16} /> Rivedi tutti i fumetti da capo
        </button>
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {tours.map((t) => {
          const tips = TIPS.filter((x) => x.tour === t.id);
          if (!tips.length) return null;
          const fresh = tips.filter((x) => since && x.since > since && !seen.has(x.id)).length;
          const done = tips.every((x) => seen.has(x.id));
          return (
            <li key={t.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-medium">
                  {t.label}
                  {fresh > 0 && (
                    <span className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[0.75em] text-white">
                      <Sparkles size={11} /> {fresh} novità
                    </span>
                  )}
                </div>
                <div className="text-[0.85em] text-muted">
                  {tips.length} {tips.length === 1 ? "fumetto" : "fumetti"} · {done ? "già visti" : "da vedere"}
                </div>
              </div>
              <button className="btn" onClick={() => replay(t.id, t.path)}>Rivedi</button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
