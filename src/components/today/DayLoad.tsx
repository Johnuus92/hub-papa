"use client";

import { useHub } from "@/lib/store";
import { effortMin, fmtMin, todayLoad } from "@/lib/effort";

/**
 * Carico della giornata: anello a tacche che si riempie con le attività fatte
 * e barra a segmenti (uno per attività, largo quanto il suo impegno).
 */
export default function DayLoad() {
  const { state } = useHub();
  const { open, done, left, doneMin } = todayLoad(state.work.tasks);
  const total = left + doneMin;
  if (!total) return null;
  const f = doneMin / total;
  const R = 22;
  const C = 2 * Math.PI * R;
  const segs = [...done.map((t) => ({ t, done: true })), ...open.map((t) => ({ t, done: false }))];
  return (
    <div className="mb-2 flex items-center gap-3 rounded-2xl bg-hover/60 p-3" data-tour="carico">
      <svg viewBox="0 0 56 56" className="h-12 w-12 shrink-0" aria-hidden>
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * 2 * Math.PI - Math.PI / 2;
          return <line key={i} x1={28 + 25.5 * Math.cos(a)} y1={28 + 25.5 * Math.sin(a)} x2={28 + 27.5 * Math.cos(a)} y2={28 + 27.5 * Math.sin(a)} stroke={i / 24 < f ? "var(--accent)" : "var(--muted)"} strokeOpacity={i / 24 < f ? 1 : 0.35} strokeWidth="1.2" strokeLinecap="round" />;
        })}
        <circle cx="28" cy="28" r={R} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="4" />
        <circle cx="28" cy="28" r={R} fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${C * f} ${C}`} transform="rotate(-90 28 28)" style={{ transition: "stroke-dasharray 700ms var(--ease-soft)" }} />
        <text x="28" y="32" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{Math.round(f * 100)}%</text>
      </svg>
      <div className="min-w-0 flex-1">
        <div className="text-[0.92em] font-medium">{left ? <>Attività di oggi: circa <b>{fmtMin(left)}</b> per finirle</> : "Tutto fatto per oggi"}</div>
        <div className="mb-1.5 text-[0.8em] text-muted">{done.length} fatte · {open.length} da fare · tempo stimato per ogni attività, puoi cambiarlo aprendola</div>
        <div className="flex h-1.5 gap-[3px]" role="img" aria-label={`${done.length} attività fatte su ${segs.length}`}>
          {segs.map(({ t, done }) => (
            <span
              key={t.id}
              title={`${t.title} · ${fmtMin(effortMin(t))}`}
              className="rounded-full"
              style={{ flexGrow: effortMin(t), background: done ? "var(--accent)" : "color-mix(in srgb, var(--muted) 30%, transparent)", transition: "background 500ms var(--ease-soft), flex-grow 500ms var(--ease-soft)" }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
