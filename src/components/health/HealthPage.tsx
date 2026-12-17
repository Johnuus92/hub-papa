"use client";

import { useEffect, useMemo, useState } from "react";
import { Dumbbell, HeartPulse, RefreshCw, Settings2, TrendingDown, TrendingUp } from "lucide-react";
import { useHub } from "@/lib/store";
import { timeAgo } from "@/lib/fetcher";
import { addDays, dayOf, fmt, GROUPS, HEADLINE, METRIC, METRICS, SOURCES, usual, type HealthSource } from "@/lib/health";
import { NOT_MEDICAL } from "@/lib/health-guide";
import { HealthChart, Sparkline } from "./HealthChart";
import HealthSources from "./HealthSources";
import { useHealth } from "./useHealth";
import { useAppleAutoRun } from "./appleRun";

const SPANS = [
  { n: 7, label: "7 giorni" },
  { n: 30, label: "30 giorni" },
  { n: 90, label: "3 mesi" },
];

/** Sezione Salute: i numeri di oggi da tutti i dispositivi, l'andamento e i collegamenti. */
export default function HealthPage() {
  const h = useHealth();
  useAppleAutoRun(h);
  const { update, state } = useHub();
  const [today, setToday] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [span, setSpan] = useState(30);
  const [showSources, setShowSources] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data locale del browser
    setToday(dayOf(new Date()));
  }, []);

  // ultimo valore di ogni misura (entro 3 giorni per le schede in alto)
  const latest = useMemo(() => {
    const out = new Map<string, { day: string; value: number; source: HealthSource }>();
    for (const [metric, days] of h.best) {
      const last = [...days.keys()].sort().pop();
      if (last) out.set(metric, { day: last, ...days.get(last)! });
    }
    return out;
  }, [h.best]);

  if (!today) return <div className="page" />;
  const hasData = latest.size > 0;
  const recent = (d: string) => Date.parse(today) - Date.parse(d) <= 3 * 86400000;
  const tiles = HEADLINE.filter((id) => latest.has(id) && recent(latest.get(id)!.day));
  const metric = sel && h.best.has(sel) ? sel : tiles[0] ?? [...latest.keys()][0];
  const m = metric ? METRIC[metric] : null;
  const lastSync = h.links.map((l) => l.syncedAt).concat(h.phone?.last_used ?? null).filter(Boolean).sort().pop();
  const setPref = (id: string, src: HealthSource | "") =>
    update((s) => {
      const prefs = { ...(s.settings.healthPrefs ?? {}) };
      if (src) prefs[id] = src;
      else delete prefs[id];
      return { ...s, settings: { ...s.settings, healthPrefs: prefs } };
    });

  if (!h.signedIn) return <div className="page"><h1 className="page-title">Salute</h1><p className="text-muted">Per la sezione Salute serve l&apos;accesso con Google.</p></div>;

  return (
    <div className="page flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Salute</h1>
          <p className="text-muted">Passi, sonno, cuore e recupero da iPhone, Android, Whoop e Garmin, tutti in un posto.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {lastSync && <span className="text-[0.85em] text-muted">Aggiornato {timeAgo(lastSync)}</span>}
          {h.links.some((l) => l.connected) && (
            <button className="btn" onClick={() => void h.sync(true)} disabled={h.syncing}>
              <RefreshCw size={16} className={h.syncing ? "animate-spin" : ""} /> {h.syncing ? "Aggiorno…" : "Aggiorna"}
            </button>
          )}
          {hasData && <button data-tour="salute-dispositivi" className={`btn ${showSources ? "btn-primary" : ""}`} onClick={() => setShowSources((v) => !v)}><Settings2 size={16} /> Dispositivi</button>}
        </div>
      </header>

      {h.missingTables && (
        <p className="card text-critical">⚠ Il database non ha ancora le tabelle della sezione Salute: va eseguito una volta <code>supabase/salute.sql</code> (vedi docs/salute.md).</p>
      )}
      {h.error && <p className="text-critical">⚠ {h.error}</p>}

      {(!hasData || showSources) && !h.missingTables && (
        <section className="flex flex-col gap-3">
          {!hasData && (
            <div className="card flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: "#ff2d5522", color: "#ff2d55" }}><HeartPulse size={26} /></span>
              <div>
                <h2 className="text-[1.2em] font-bold">Collega il tuo dispositivo</h2>
                <p className="text-muted">Scegli qui sotto quello che usi (anche più di uno). Bastano un paio di minuti, una volta sola: poi i dati arrivano da soli.</p>
              </div>
            </div>
          )}
          <div data-tour={hasData ? undefined : "salute-dispositivi"}><HealthSources h={h} /></div>
        </section>
      )}

      {hasData && (
        <>
          <section data-tour="salute-schede" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {tiles.map((id) => {
              const l = latest.get(id)!;
              const days = h.best.get(id);
              const avg = usual(days, l.day);
              const diff = avg != null && avg !== 0 ? (l.value - avg) / Math.abs(avg) : null;
              const good = diff == null || Math.abs(diff) < 0.05 || !METRIC[id].better ? null : (diff > 0) === (METRIC[id].better === "up");
              return (
                <button key={id} onClick={() => setSel(id)} className={`card flex flex-col gap-1 text-left ${metric === id ? "ring-2 ring-primary" : ""}`} aria-pressed={metric === id}>
                  <span className="flex items-center justify-between gap-2 text-[0.85em] text-muted">
                    <span className="truncate">{METRIC[id].label}</span>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[0.8em] font-semibold text-white" style={{ background: SOURCES[l.source].color }}>{SOURCES[l.source].short}</span>
                  </span>
                  <span className="text-[1.6em] font-bold leading-tight">{fmt(id, l.value)}</span>
                  <span className="text-[0.8em] text-muted">
                    {l.day === today ? "oggi" : l.day === addDays(today, -1) ? "ieri" : new Date(`${l.day}T12:00:00`).toLocaleDateString("it-IT", { weekday: "long" })}
                    {diff != null && Math.abs(diff) >= 0.05 && (
                      <span className={`ml-1.5 inline-flex items-center gap-0.5 font-semibold ${good == null ? "" : good ? "text-primary" : "text-critical"}`}>
                        {diff > 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {Math.round(Math.abs(diff) * 100)}% {diff > 0 ? "sopra" : "sotto"} il solito
                      </span>
                    )}
                  </span>
                  <Sparkline metric={id} days={days} today={today} color={SOURCES[l.source].color} />
                </button>
              );
            })}
          </section>

          {metric && m && (
            <section className="card flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[1.2em] font-bold">{m.label}</h2>
                  {m.hint && <p className="text-[0.9em] text-muted">{m.hint}</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {SPANS.map((s) => (
                    <button key={s.n} className={`chip ${span === s.n ? "chip-active" : ""}`} aria-pressed={span === s.n} onClick={() => setSpan(s.n)}>{s.label}</button>
                  ))}
                </div>
              </div>
              <HealthChart metric={metric} days={h.best.get(metric)} today={today} span={span} />
              <Summary metric={metric} days={h.best.get(metric)} today={today} span={span} />
            </section>
          )}

          <section className="grid gap-4 xl:grid-cols-2">
            {GROUPS.map((g) => {
              const items = METRICS.filter((x) => x.group === g.id && latest.has(x.id));
              if (!items.length) return null;
              return (
                <div key={g.id} className="card flex flex-col gap-1">
                  <h2 className="mb-1 font-bold">{g.emoji} {g.label}</h2>
                  {items.map((x) => {
                    const l = latest.get(x.id)!;
                    const avg7 = average(h.best.get(x.id), today, 7);
                    const srcs = [...new Set(h.rows.filter((r) => r.metric === x.id).map((r) => r.source))];
                    return (
                      <div key={x.id} className={`flex items-center gap-3 rounded-lg px-2 py-1.5 ${metric === x.id ? "bg-background" : ""}`}>
                        <button className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => { setSel(x.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{x.label}</button>
                        <span className="w-28 text-right font-semibold">{fmt(x.id, l.value)}</span>
                        <span className="hidden w-32 text-right text-[0.85em] text-muted sm:inline">{avg7 != null ? `media 7 gg ${fmt(x.id, avg7, false)}` : ""}</span>
                        {srcs.length > 1 ? (
                          <select className="input !w-auto !py-0.5 text-[0.8em]" value={state.settings.healthPrefs?.[x.id] ?? ""} onChange={(e) => setPref(x.id, e.target.value as HealthSource | "")} aria-label={`Fonte per ${x.label}`} title="Quale dispositivo usare quando più di uno misura la stessa cosa">
                            <option value="">Automatica</option>
                            {srcs.map((s) => <option key={s} value={s}>{SOURCES[s].short}</option>)}
                          </select>
                        ) : (
                          <span className="w-20 text-right text-[0.8em] font-semibold" style={{ color: SOURCES[l.source].color }}>{SOURCES[l.source].short}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>

          {h.workouts.length > 0 && (
            <section className="card flex flex-col gap-2">
              <h2 className="font-bold"><Dumbbell size={18} className="mr-1 inline" /> Allenamenti recenti</h2>
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {h.workouts.slice(0, 12).map((w) => {
                  const meta = (w.meta ?? {}) as { sport?: string; kcal?: number; km?: number; hr?: number; strain?: number };
                  return (
                    <div key={`${w.source}${w.k}`} className="rounded-xl border border-line p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold capitalize">{(meta.sport ?? "Allenamento").replace(/_/g, " ")}</span>
                        <span className="text-[0.8em] font-semibold" style={{ color: SOURCES[w.source].color }}>{SOURCES[w.source].short}</span>
                      </div>
                      <p className="text-[0.85em] text-muted">
                        {new Date(w.at ?? `${w.day}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short", ...(w.at ? { hour: "2-digit", minute: "2-digit" } : {}) })}
                      </p>
                      <p className="text-[0.9em]">{[w.value != null && `${w.value} min`, meta.km && `${meta.km.toLocaleString("it-IT")} km`, meta.kcal && `${meta.kcal} kcal`, meta.hr && `${Math.round(meta.hr)} bpm medi`, meta.strain && `sforzo ${meta.strain.toFixed(1)}`].filter(Boolean).join(" · ")}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          <p className="text-[0.85em] text-muted">{NOT_MEDICAL}</p>
        </>
      )}
    </div>
  );
}

function average(days: Map<string, { value: number }> | undefined, today: string, n: number) {
  if (!days) return null;
  const vals: number[] = [];
  for (const [d, v] of days) if (Date.parse(today) - Date.parse(d) < n * 86400000 && d <= today) vals.push(v.value);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

function Summary({ metric, days, today, span }: { metric: string; days: Map<string, { value: number }> | undefined; today: string; span: number }) {
  if (!days) return null;
  const vals = [...days.entries()].filter(([d]) => Date.parse(today) - Date.parse(d) < span * 86400000 && d <= today).map(([, v]) => v.value);
  if (!vals.length) return null;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const total = METRIC[metric]?.agg === "sum" ? vals.reduce((a, b) => a + b, 0) : null;
  const best = METRIC[metric]?.better === "down" ? Math.min(...vals) : Math.max(...vals);
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-1 text-[0.92em]">
      <span>Media: <b>{fmt(metric, avg)}</b></span>
      {total != null && METRIC[metric]?.base !== "s" && <span>Totale: <b>{fmt(metric, total)}</b></span>}
      <span>{METRIC[metric]?.better ? "Migliore" : "Massimo"}: <b>{fmt(metric, best)}</b></span>
      <span className="text-muted">{vals.length} giorni con dati · la riga tratteggiata è la media</span>
    </p>
  );
}
