"use client";

import { addDays, display, fmt, METRIC, SOURCES, type HealthSource } from "@/lib/health";

type Days = Map<string, { value: number; source: HealthSource }> | undefined;

/** Barre per giorno (le misure che si sommano) o linea (le altre), con la media del periodo tratteggiata. */
export function HealthChart({ metric, days, today, span, height = 180 }: { metric: string; days: Days; today: string; span: number; height?: number }) {
  const m = METRIC[metric];
  const list = Array.from({ length: span }, (_, i) => {
    const day = addDays(today, i - span + 1);
    const v = days?.get(day);
    return { day, v: v ? display(metric, v.value) : null, raw: v?.value ?? null, source: v?.source };
  });
  const vals = list.map((x) => x.v).filter((v): v is number => v != null);
  if (!vals.length) return <p className="py-10 text-center text-muted">Nessun dato in questo periodo.</p>;
  const bars = m?.agg === "sum" || m?.base === "s";
  const max = Math.max(...vals);
  const min = bars ? 0 : Math.min(...vals);
  const pad = (max - min) * 0.15 || Math.abs(max) * 0.1 || 1;
  const lo = bars ? 0 : min - pad;
  const hi = max + pad;
  const W = 1000;
  const H = height;
  const step = W / span;
  const y = (v: number) => H - 4 - ((v - lo) / (hi - lo)) * (H - 16);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const pts = list.map((x, i) => (x.v == null ? null : `${i * step + step / 2},${y(x.v)}`)).filter(Boolean);
  const counts = new Map<string, number>();
  for (const x of list) if (x.source) counts.set(x.source, (counts.get(x.source) ?? 0) + 1);
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] as HealthSource | undefined;
  const lineColor = main ? SOURCES[main].color : "var(--primary)";
  const labelEvery = span <= 14 ? 1 : span <= 31 ? 5 : 15;
  return (
    <div>
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${m?.label ?? metric}, ultimi ${span} giorni`} preserveAspectRatio="none" style={{ height }}>
      <line x1={0} x2={W} y1={y(avg)} y2={y(avg)} stroke="var(--muted, #888)" strokeDasharray="6 6" strokeWidth={1.5} opacity={0.6} vectorEffect="non-scaling-stroke" />
      {bars
        ? list.map((x, i) =>
            x.v == null ? null : (
              <rect key={x.day} x={i * step + step * 0.18} width={step * 0.64} y={y(x.v)} height={Math.max(2, H - 4 - y(x.v))} rx={Math.min(6, step * 0.2)} fill={x.source ? SOURCES[x.source].color : "var(--primary)"} opacity={x.day === today ? 1 : 0.8}>
                <title>{`${new Date(`${x.day}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}: ${fmt(metric, x.raw)}${x.source ? ` · ${SOURCES[x.source].short}` : ""}`}</title>
              </rect>
            ),
          )
        : (
          <>
            <polyline points={pts.join(" ")} fill="none" stroke={lineColor} strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {list.map((x, i) =>
              x.v == null ? null : (
                <circle key={x.day} cx={i * step + step / 2} cy={y(x.v)} r={8} fill="transparent">
                  <title>{`${new Date(`${x.day}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}: ${fmt(metric, x.raw)}${x.source ? ` · ${SOURCES[x.source].short}` : ""}`}</title>
                </circle>
              ),
            )}
          </>
        )}
    </svg>
    <div className="relative h-5 text-[0.75em] text-muted" aria-hidden>
      {list.map((x, i) =>
        (span - 1 - i) % labelEvery === 0 ? (
          <span key={x.day} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((i + 0.5) / span) * 100}%` }}>
            {span <= 14 ? `${new Date(`${x.day}T12:00:00`).toLocaleDateString("it-IT", { weekday: "narrow" })} ${Number(x.day.slice(8))}` : `${Number(x.day.slice(8))}/${Number(x.day.slice(5, 7))}`}
          </span>
        ) : null,
      )}
    </div>
    </div>
  );
}

/** Mini grafico per le schede (ultimi 14 giorni). */
export function Sparkline({ days, today, color = "currentColor" }: { metric?: string; days: Days; today: string; color?: string }) {
  const list = Array.from({ length: 14 }, (_, i) => days?.get(addDays(today, i - 13))?.value ?? null);
  const vals = list.filter((v): v is number => v != null);
  if (vals.length < 2) return null;
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const span = max - min || 1;
  const pts = list.map((v, i) => (v == null ? null : `${(i / 13) * 100},${28 - ((v - min) / span) * 24}`)).filter(Boolean);
  return (
    <svg viewBox="0 0 100 30" className="h-8 w-full" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
