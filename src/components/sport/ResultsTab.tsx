"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, RefreshCw, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { LEAGUES, followedLeagues, leagueOf, type LiveMatch } from "@/lib/sport";
import { MatchRow, LiveDot } from "./MatchRow";
import { json } from "./useSport";

const romeIso = (t: number) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const shift = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Risultati del giorno per competizione, aggiornati da soli mentre ci sono partite in corso. */
export default function ResultsTab() {
  const { state, update } = useHub();
  const key = useMemo(() => followedLeagues(state).join(","), [state]);
  const leagues = key ? key.split(",") : [];
  const fav = useMemo(() => new Set(state.sport.teams.map((t) => t.id)), [state.sport.teams]);
  const [today, setToday] = useState("");
  const [day, setDay] = useState("");
  const [onlyLive, setOnlyLive] = useState(false);
  const [data, setData] = useState<Record<string, LiveMatch[] | string>>({});
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);

  useEffect(() => {
    const t = romeIso(Date.now());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data di oggi, solo lato client
    setToday(t);
    setDay(t);
  }, []);

  const load = useCallback(async () => {
    if (!day) return;
    setBusy(true);
    const out: Record<string, LiveMatch[] | string> = {};
    await Promise.all(
      key.split(",").filter(Boolean).map(async (l) => {
        try {
          out[l] = await json<LiveMatch[]>(`/api/sport?op=scoreboard&league=${encodeURIComponent(l)}&date=${day.replaceAll("-", "")}`);
        } catch (e) {
          out[l] = (e as Error).message;
        }
      }),
    );
    setData(out);
    setBusy(false);
  }, [day, key]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carica i risultati del giorno scelto
    void load();
  }, [load]);

  const anyLive = Object.values(data).some((v) => Array.isArray(v) && v.some((m) => m.state === "in"));
  useEffect(() => {
    if (!anyLive) return;
    const t = setInterval(() => void load(), 30000);
    return () => clearInterval(t);
  }, [anyLive, load]);

  const setFollow = (follow: string[]) => update((s) => ({ ...s, sport: { ...s.sport, follow } }));
  const teamLeagues = new Set(state.sport.teams.map((t) => t.league));
  const days = day ? [-3, -2, -1, 0, 1, 2, 3].map((n) => shift(day, n)) : [];
  const liveCount = Object.values(data).reduce((n, v) => n + (Array.isArray(v) ? v.filter((m) => m.state === "in").length : 0), 0);

  const sections = leagues
    .map((l) => ({ l, v: data[l] }))
    .map(({ l, v }) => ({ l, list: Array.isArray(v) ? (onlyLive ? v.filter((m) => m.state === "in") : v) : [], err: typeof v === "string" ? v : "" }))
    // prima le competizioni con le squadre preferite
    .sort((a, b) => Number(b.list.some((m) => fav.has(m.home.id) || fav.has(m.away.id))) - Number(a.list.some((m) => fav.has(m.home.id) || fav.has(m.away.id))));
  const shown = sections.filter((s) => s.list.length);

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-3 p-3">
        <div className="flex items-center gap-1">
          <button className="btn-icon shrink-0" aria-label="Giorni precedenti" onClick={() => setDay(shift(day, -1))}>
            <ChevronLeft size={16} />
          </button>
          <div className="grid flex-1 grid-cols-7 gap-1">
            {days.map((d) => {
              const dt = new Date(d + "T12:00:00");
              return (
                <button
                  key={d}
                  onClick={() => setDay(d)}
                  className={`flex flex-col items-center rounded-xl py-1.5 ${d === day ? "bg-foreground text-background" : "hover:bg-hover"}`}
                >
                  <span className="text-[0.75em] uppercase opacity-75">{d === today ? "Oggi" : dt.toLocaleDateString("it-IT", { weekday: "short" })}</span>
                  <span className="font-semibold tabular-nums">{dt.toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</span>
                </button>
              );
            })}
          </div>
          <button className="btn-icon shrink-0" aria-label="Giorni successivi" onClick={() => setDay(shift(day, 1))}>
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={`chip inline-flex items-center gap-1.5 ${onlyLive ? "chip-active" : ""}`} onClick={() => setOnlyLive(!onlyLive)}>
            <LiveDot /> In corso{liveCount ? ` (${liveCount})` : ""}
          </button>
          <input type="date" className="input py-1" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Scegli il giorno" />
          {day !== today && today && <button className="chip" onClick={() => setDay(today)}>Torna a oggi</button>}
          <span className="flex-1" />
          <button className="chip" onClick={() => setEdit(!edit)}>{edit ? "Fatto" : "Competizioni"}</button>
          <button className="btn-icon" onClick={() => void load()} aria-label="Aggiorna" disabled={busy}>
            <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
          </button>
        </div>
        {edit && (
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <p className="text-[0.85em] text-muted">Scegli le competizioni da seguire. Quelle delle tue squadre ci sono sempre.</p>
            <div className="flex flex-wrap gap-1.5">
              {LEAGUES.map((l) => {
                const on = leagues.includes(l.slug);
                const locked = teamLeagues.has(l.slug);
                return (
                  <button
                    key={l.slug}
                    disabled={locked}
                    className={`chip inline-flex items-center gap-1 ${on ? "chip-active" : ""} disabled:opacity-60`}
                    onClick={() => setFollow(on ? (state.sport.follow ?? []).filter((x) => x !== l.slug) : [...(state.sport.follow ?? []), l.slug])}
                  >
                    {on ? !locked && <X size={13} /> : <Plus size={13} />} {l.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {!leagues.length && <p className="card text-muted">Nessuna competizione seguita: tocca «Competizioni» e scegline qualcuna.</p>}
      {leagues.length > 0 && !shown.length && (
        <p className="card text-muted">{busy && !Object.keys(data).length ? "Carico i risultati…" : onlyLive ? "In questo momento non ci sono partite in corso." : "Nessuna partita in questo giorno nelle competizioni che segui."}</p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {shown.map(({ l, list }) => (
          <section key={l} className="card p-3">
            <h3 className="mb-1 flex items-center justify-between px-3 text-[0.95em] font-semibold">
              {leagueOf(l)?.name ?? l}
              <span className="text-[0.85em] font-normal text-muted">{list.length} {list.length === 1 ? "partita" : "partite"}</span>
            </h3>
            <ul className="flex flex-col divide-y divide-line">
              {list.map((m) => <MatchRow key={m.id} m={m} fav={fav} />)}
            </ul>
          </section>
        ))}
      </div>
      {sections.some((s) => s.err) && (
        <p className="text-[0.85em] text-muted">Non arrivati: {sections.filter((s) => s.err).map((s) => leagueOf(s.l)?.name).join(", ")}.</p>
      )}
    </div>
  );
}
