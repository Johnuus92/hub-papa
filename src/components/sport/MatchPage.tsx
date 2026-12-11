"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MapPin, RefreshCw, Tv } from "lucide-react";
import { useHub } from "@/lib/store";
import { tvFor, type MatchDetail, type MatchEvent } from "@/lib/sport";
import { Crest, LiveDot } from "./MatchRow";
import { json } from "./useSport";

const ICON: Record<MatchEvent["kind"], string> = { gol: "⚽", rigore: "⚽", autogol: "⚽", giallo: "", rosso: "", cambio: "⇄", altro: "✕" };

function EventMark({ k }: { k: MatchEvent["kind"] }) {
  if (k === "giallo" || k === "rosso") return <span className={`inline-block h-4 w-3 rounded-[2px] ${k === "giallo" ? "bg-yellow-400" : "bg-critical"}`} aria-label={k === "giallo" ? "Ammonizione" : "Espulsione"} />;
  return <span aria-hidden className={k === "cambio" ? "text-primary" : ""}>{ICON[k]}</span>;
}

/** Scheda partita: punteggio, cronaca dei momenti chiave, statistiche a confronto e formazioni. */
export default function MatchPage() {
  const params = useSearchParams();
  const league = params.get("l") ?? "";
  const id = params.get("id") ?? "";
  const { state } = useHub();
  const [m, setM] = useState<MatchDetail | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setM(await json<MatchDetail>(`/api/sport?op=summary&league=${encodeURIComponent(league)}&id=${encodeURIComponent(id)}`));
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }, [league, id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carica la partita
    void load();
  }, [load]);
  useEffect(() => {
    if (m?.state !== "in") return;
    const t = setInterval(() => void load(), 30000);
    return () => clearInterval(t);
  }, [m?.state, load]);

  const back = (
    <Link href="/sport?vista=risultati" className="btn self-start">
      <ArrowLeft size={16} /> Risultati
    </Link>
  );
  if (err) return <div className="page flex flex-col gap-4">{back}<p className="card text-muted">{err}</p></div>;
  if (!m) return <div className="page flex flex-col gap-4">{back}<p className="card text-muted">Carico la partita…</p></div>;

  const live = m.state === "in";
  const when = new Date(m.date).toLocaleString("it-IT", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  const tv = tvFor(state, m.league);
  const events = [...m.events].reverse(); // dal più recente, come una cronaca

  return (
    <div className="page flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        {back}
        <button className="btn-icon" onClick={() => void load()} aria-label="Aggiorna" disabled={busy}>
          <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
        </button>
      </div>

      <section className="card flex flex-col items-center gap-3 text-center">
        <p className="text-[0.9em] text-muted first-letter:uppercase">
          {m.competition} · {when}
        </p>
        <div className="grid w-full max-w-3xl grid-cols-[1fr_auto_1fr] items-center gap-4">
          {[m.home].map((t) => (
            <div key="h" className="flex flex-col items-center gap-2">
              <Crest src={t.logo} name={t.name} size={64} />
              <span className="text-[1.1em] font-semibold">{t.name}</span>
            </div>
          ))}
          <div className="flex flex-col items-center gap-1">
            <span className={`text-[2.6em] font-bold leading-none tabular-nums ${live ? "text-critical" : ""}`}>
              {m.home.score !== undefined ? `${m.home.score} - ${m.away.score ?? 0}` : "–"}
            </span>
            <span className={`flex items-center gap-1.5 text-[0.95em] ${live ? "font-semibold text-critical" : "text-muted"}`}>
              {live && <LiveDot />}
              {m.state === "pre" ? `Inizio ${m.status}` : m.status}
            </span>
          </div>
          {[m.away].map((t) => (
            <div key="a" className="flex flex-col items-center gap-2">
              <Crest src={t.logo} name={t.name} size={64} />
              <span className="text-[1.1em] font-semibold">{t.name}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-[0.85em]">
          {m.venue && <span className="inline-flex items-center gap-1 text-muted"><MapPin size={13} /> {m.venue}</span>}
          {tv && m.state !== "post" && <span className="inline-flex items-center gap-1.5 rounded-full bg-hover px-3 py-0.5"><Tv size={13} /> {tv}</span>}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Momenti chiave</h2>
          {!events.length ? (
            <p className="text-muted">{m.state === "pre" ? "La partita non è ancora iniziata." : "Nessun evento disponibile."}</p>
          ) : (
            <ol className="flex flex-col">
              {events.map((e, i) => (
                <li key={i} className={`flex items-center gap-3 border-t border-line py-2 first:border-0 ${e.side === "away" ? "flex-row-reverse text-right" : ""}`}>
                  <span className="w-11 shrink-0 text-center text-[0.85em] font-semibold tabular-nums text-muted">{e.minute}</span>
                  <EventMark k={e.kind} />
                  <span className={`min-w-0 flex-1 ${e.kind === "gol" || e.kind === "rigore" || e.kind === "autogol" ? "font-semibold" : ""}`}>{e.text}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card">
          <h2 className="mb-1 font-semibold">Statistiche</h2>
          {!m.stats.length ? (
            <p className="mt-2 text-muted">{m.state === "pre" ? "Le statistiche arrivano a partita iniziata." : "Statistiche non disponibili."}</p>
          ) : (
            <>
              <div className="mb-2 flex justify-between text-[0.8em] text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-series-1" />{m.home.name}</span>
                <span className="flex items-center gap-1.5">{m.away.name}<span className="h-2.5 w-2.5 rounded-full bg-series-2" /></span>
              </div>
              <ul className="flex flex-col gap-3">
                {m.stats.map((s) => {
                  const h = parseFloat(s.home) || 0;
                  const a = parseFloat(s.away) || 0;
                  const tot = h + a || 1;
                  return (
                    <li key={s.label}>
                      <div className="mb-1 flex justify-between text-[0.92em] tabular-nums">
                        <span className={h > a ? "font-bold" : ""}>{s.home}</span>
                        <span className="text-muted">{s.label}</span>
                        <span className={a > h ? "font-bold" : ""}>{s.away}</span>
                      </div>
                      <div className="flex h-1.5 gap-0.5">
                        <div className="flex flex-1 justify-end overflow-hidden rounded-l-full bg-hover"><div className="h-full rounded-l-full bg-series-1" style={{ width: `${(h / tot) * 100}%` }} /></div>
                        <div className="flex-1 overflow-hidden rounded-r-full bg-hover"><div className="h-full rounded-r-full bg-series-2" style={{ width: `${(a / tot) * 100}%` }} /></div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>

      {m.lineups.length > 0 && (
        <section className="card">
          <h2 className="mb-3 font-semibold">Formazioni</h2>
          <div className="grid gap-6 md:grid-cols-2">
            {(["home", "away"] as const).map((sd) => {
              const l = m.lineups.find((x) => x.side === sd);
              const t = sd === "home" ? m.home : m.away;
              if (!l) return <div key={sd} />;
              return (
                <div key={sd}>
                  <h3 className="mb-2 flex items-center gap-2 font-semibold">
                    <Crest src={t.logo} name={t.name} size={22} /> {t.name}
                    {l.formation && <span className="rounded-md bg-hover px-2 text-[0.85em] font-medium">{l.formation}</span>}
                  </h3>
                  <ul className="columns-1 text-[0.95em] sm:columns-2">
                    {l.starters.map((p) => <li key={p} className="py-0.5">{p}</li>)}
                  </ul>
                  {l.bench.length > 0 && (
                    <>
                      <p className="mt-3 text-[0.82em] font-semibold uppercase text-muted">Panchina</p>
                      <ul className="columns-1 text-[0.9em] text-muted sm:columns-2">
                        {l.bench.map((p) => <li key={p} className="py-0.5">{p}</li>)}
                      </ul>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
