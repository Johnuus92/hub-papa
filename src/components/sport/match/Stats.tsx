"use client";

import type { MatchDetail } from "@/lib/sport";

const SHOT_IT = { gol: "Gol", porta: "In porta", fuori: "Fuori", murato: "Respinto" } as const;

/** Statistiche di squadra a gruppi, con barre a confronto, e l'elenco (o la mappa) dei tiri. */
export default function Stats({ m }: { m: MatchDetail }) {
  const groups = [...new Set(m.stats.map((s) => s.group))];
  const located = m.shots.filter((s) => s.x !== undefined && s.y !== undefined);
  // i tiri hanno senso solo nel calcio: negli altri sport le statistiche prendono tutta la larghezza
  const soccer = (m.sport ?? "calcio") === "calcio";
  const showShots = soccer || m.shots.length > 0;
  return (
    <div className={`grid gap-4 ${showShots ? "xl:grid-cols-2" : ""}`}>
      <section className="card">
        <div className="mb-3 flex justify-between text-[0.85em] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-series-1" />{m.home.name}</span>
          <span className="flex items-center gap-1.5">{m.away.name}<span className="h-2.5 w-2.5 rounded-full bg-series-2" /></span>
        </div>
        {!m.stats.length && <p className="text-muted">{m.state === "pre" ? "Le statistiche arrivano a partita iniziata." : "Statistiche non disponibili."}</p>}
        <div className={showShots ? "flex flex-col gap-5" : "grid gap-x-10 gap-y-5 lg:grid-cols-2"}>
          {groups.map((g) => (
            <div key={g}>
              <h3 className="mb-2 text-[0.8em] font-semibold uppercase tracking-wide text-muted">{g}</h3>
              <ul className="flex flex-col gap-3">
                {m.stats
                  .filter((s) => s.group === g)
                  .map((s) => {
                    const tot = s.hv + s.av || 1;
                    return (
                      <li key={s.label}>
                        <div className="mb-1 flex justify-between text-[0.92em] tabular-nums">
                          <span className={s.hv > s.av ? "font-bold" : ""}>{s.home}</span>
                          <span className="text-muted">{s.label}</span>
                          <span className={s.av > s.hv ? "font-bold" : ""}>{s.away}</span>
                        </div>
                        <div className="flex h-1.5 gap-0.5">
                          <div className="flex flex-1 justify-end overflow-hidden rounded-l-full bg-hover"><div className="h-full rounded-l-full bg-series-1" style={{ width: `${(s.hv / tot) * 100}%` }} /></div>
                          <div className="flex-1 overflow-hidden rounded-r-full bg-hover"><div className="h-full rounded-r-full bg-series-2" style={{ width: `${(s.av / tot) * 100}%` }} /></div>
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {showShots && <section className="card">
        <h2 className="mb-3 font-semibold">Tiri</h2>
        {!m.shots.length && <p className="text-muted">Nessun tiro registrato nella cronaca.</p>}
        {located.length > 2 && (
          <div className="relative mb-4 w-full overflow-hidden rounded-xl" style={{ aspectRatio: "105 / 68", background: "#2f8a4c" }}>
            <svg viewBox="0 0 105 68" className="absolute inset-0 h-full w-full" role="img" aria-label="Mappa dei tiri">
              <g fill="none" stroke="rgba(255,255,255,.5)" strokeWidth=".35">
                <rect x="1" y="1" width="103" height="66" />
                <line x1="52.5" y1="1" x2="52.5" y2="67" />
                <rect x="1" y="13.85" width="16.5" height="40.3" />
                <rect x="87.5" y="13.85" width="16.5" height="40.3" />
              </g>
              {located.map((s, i) => {
                // casa attacca a destra, ospiti a sinistra
                const x = s.side === "home" ? 1 + s.x! * 103 : 104 - s.x! * 103;
                const y = s.side === "home" ? 1 + s.y! * 66 : 67 - s.y! * 66;
                return (
                  <circle key={i} cx={x} cy={y} r={s.xg !== undefined ? 1 + Math.sqrt(s.xg) * 3 : s.kind === "gol" ? 1.9 : 1.3} className={s.side === "home" ? "fill-series-1" : "fill-series-2"} stroke="#fff" strokeWidth={s.kind === "gol" ? 0.6 : 0.3} opacity={s.kind === "fuori" || s.kind === "murato" ? 0.6 : 1}>
                    <title>{`${s.minute}' ${s.player ?? ""} · ${SHOT_IT[s.kind]}${s.xg !== undefined ? ` · xG ${s.xg}` : ""}`}</title>
                  </circle>
                );
              })}
            </svg>
          </div>
        )}
        <ul className="flex flex-col">
          {m.shots.map((s, i) => (
            <li key={i} className={`flex items-center gap-3 border-t border-line py-1.5 first:border-0 ${s.side === "away" ? "flex-row-reverse text-right" : ""}`}>
              <span className="w-9 shrink-0 text-center text-[0.85em] tabular-nums text-muted">{s.minute}&apos;</span>
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.side === "home" ? "bg-series-1" : "bg-series-2"}`} />
              <span className="min-w-0 flex-1 truncate">{s.player ?? (s.side === "home" ? m.home.name : m.away.name)}</span>
              {s.xg !== undefined && <span className="text-[0.8em] tabular-nums text-muted">xG {s.xg.toFixed(2)}</span>}
              <span className={`rounded-full px-2 text-[0.8em] ${s.kind === "gol" ? "bg-primary text-primary-fg" : s.kind === "porta" ? "bg-foreground text-background" : "bg-hover text-muted"}`}>{SHOT_IT[s.kind]}</span>
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
}
