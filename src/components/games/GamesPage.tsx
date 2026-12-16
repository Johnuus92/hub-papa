"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Crown, ExternalLink, Medal, Trophy } from "lucide-react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { addDaysIso, GAME_IDS, GAMES, gameDay, weekStart } from "@/lib/games/daily";
import { displayName, pushScore } from "@/lib/games/useGame";
import type { GameId } from "@/lib/types";

interface Row {
  user_id: string;
  name: string;
  game: GameId;
  day: string;
  points: number;
}

const WEEKDAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

export default function GamesPage() {
  const { state, update, session } = useHub();
  const [today, setToday] = useState("");
  const [week, setWeek] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const uid = session?.user.id;

  useEffect(() => {
    const t = gameDay();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- giorno locale
    setToday(t);
    setWeek(weekStart(t));
  }, []);
  const weekEnd = week ? addDaysIso(week, 6) : "";
  const days = week ? Array.from({ length: 7 }, (_, i) => addDaysIso(week, i)) : [];

  // punteggi della settimana di tutti gli utenti (solo con Supabase)
  useEffect(() => {
    if (!supabase || !uid || !week) return;
    let alive = true;
    supabase
      .from("game_scores")
      .select("user_id,name,game,day,points")
      .gte("day", week)
      .lte("day", weekEnd)
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setErr("Classifica non disponibile: esegui di nuovo supabase/schema.sql per creare la tabella dei punteggi.");
        else setRows((data ?? []) as Row[]);
      });
    return () => {
      alive = false;
    };
  }, [uid, week, weekEnd, state.games.results]);

  // risultati locali (anche senza accesso), sempre aggiornati
  const mine = useMemo(() => Object.values(state.games.results).filter((r) => r.day >= week && r.day <= weekEnd), [state.games.results, week, weekEnd]);

  const board = useMemo(() => {
    const all: Row[] = [...(rows ?? []).filter((r) => r.user_id !== (uid ?? "io")), ...mine.map((r) => ({ user_id: uid ?? "io", name: displayName(state, session?.user.user_metadata), game: r.game, day: r.day, points: r.points }))];
    const by = new Map<string, { name: string; total: number; played: number; perGame: Record<string, number>; me: boolean }>();
    for (const r of all) {
      const e = by.get(r.user_id) ?? { name: r.name, total: 0, played: 0, perGame: {}, me: r.user_id === (uid ?? "io") };
      e.total += r.points;
      e.played += 1;
      e.perGame[r.game] = (e.perGame[r.game] ?? 0) + r.points;
      by.set(r.user_id, e);
    }
    return [...by.values()].sort((a, b) => b.total - a.total || b.played - a.played);
  }, [rows, mine, uid, state, session]);

  const toggleShare = (on: boolean) => {
    update((s) => ({ ...s, games: { ...s.games, shareScores: on } }));
    if (on) for (const r of Object.values(state.games.results)) void pushScore({ ...state, games: { ...state.games, shareScores: true } }, uid, session?.user.user_metadata, r);
    else if (supabase && uid) void supabase.from("game_scores").delete().eq("user_id", uid).then(() => undefined);
  };

  const isThisWeek = today && week === weekStart(today);

  return (
    <div className="page flex flex-col gap-8">
      <header>
        <h1 className="page-title">Giochi del giorno</h1>
        <p className="text-muted">Ogni giorno cinque giochi nuovi, uguali per tutti. Confronta i punteggi della settimana con gli altri utenti dell&apos;hub.</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {GAME_IDS.map((g) => {
          const r = today ? state.games.results[`${g}:${today}`] : null;
          return (
            <Link key={g} href={`/giochi/${g}`} className="card flex flex-col gap-2 transition hover:-translate-y-0.5 hover:shadow-md">
              {(() => { const I = GAMES[g].icon; return <I size={34} className="text-primary" aria-hidden />; })()}
              <div className="text-[1.15em] font-semibold">{GAMES[g].title}</div>
              <p className="flex-1 text-[0.9em] text-muted">{GAMES[g].desc}</p>
              {r ? (
                <span className="self-start rounded-full bg-primary/15 px-3 py-1 text-[0.9em] font-semibold text-primary">✓ {r.points} punti</span>
              ) : (
                <span className="self-start rounded-full bg-foreground px-3 py-1 text-[0.9em] font-semibold text-background">Gioca</span>
              )}
            </Link>
          );
        })}
      </section>

      <Link href="/giochi/scacchi" data-tour="scacchi" className="card flex flex-wrap items-center gap-4 transition hover:-translate-y-0.5 hover:shadow-md">
        <Crown size={34} className="text-primary" aria-hidden />
        <div className="min-w-60 flex-1">
          <div className="text-[1.15em] font-semibold">Scacchi</div>
          <p className="text-[0.9em] text-muted">Contro il computer (facile, medio, difficile) oppure sfida un familiare iscritto all&apos;hub: ognuno muove quando può.</p>
        </div>
        <span className="rounded-full bg-foreground px-4 py-1.5 font-semibold text-background">Gioca</span>
      </Link>

      <section id="classifica" className="card flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[1.3em] font-bold"><Trophy size={20} className="text-accent" /> Classifica della settimana</h2>
          <div className="flex items-center gap-2">
            <button className="btn-icon h-9 w-9" onClick={() => setWeek((w) => addDaysIso(w, -7))} aria-label="Settimana precedente"><ChevronLeft size={18} /></button>
            <span className="min-w-44 text-center font-medium">
              {week && `${new Date(week + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" })} – ${new Date(weekEnd + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" })}`}
            </span>
            <button className="btn-icon h-9 w-9" onClick={() => setWeek((w) => addDaysIso(w, 7))} disabled={!!isThisWeek} aria-label="Settimana successiva"><ChevronRight size={18} /></button>
          </div>
        </div>
        {err && <p className="text-[0.9em] text-critical">{err}</p>}
        {!supabase && <p className="text-[0.9em] text-muted">Per confrontarti con gli altri serve l&apos;accesso con Google attivo sul sito. Per ora vedi solo i tuoi punteggi.</p>}
        {board.length === 0 ? (
          <p className="text-muted">Nessuna partita in questa settimana.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-[0.85em] text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Giocatore</th>
                  {GAME_IDS.map((g) => <th key={g} className="px-2 py-2 text-center font-medium" title={GAMES[g].title}>{(() => { const I = GAMES[g].icon; return <I size={16} className="mx-auto" aria-label={GAMES[g].title} />; })()}</th>)}
                  <th className="px-2 py-2 text-center font-medium">Partite</th>
                  <th className="py-2 pl-2 text-right font-medium">Totale</th>
                </tr>
              </thead>
              <tbody>
                {board.map((b, i) => (
                  <tr key={i} className={`border-t border-line ${b.me ? "bg-primary/10 font-semibold" : ""}`}>
                    <td className="py-2 pr-3">{i < 3 ? <Medal size={18} className={["text-amber-500", "text-slate-400", "text-orange-700"][i]} aria-label={`${i + 1}°`} /> : i + 1}</td>
                    <td className="py-2 pr-3">{b.name}{b.me && " (tu)"}</td>
                    {GAME_IDS.map((g) => <td key={g} className="px-2 py-2 text-center tabular-nums">{b.perGame[g] ?? "–"}</td>)}
                    <td className="px-2 py-2 text-center tabular-nums text-muted">{b.played}</td>
                    <td className="py-2 pl-2 text-right text-[1.15em] font-bold tabular-nums">{b.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[0.85em] text-muted">Ogni gioco vale da 0 a 6 punti al giorno: al massimo 210 punti a settimana.</p>
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="text-[1.2em] font-bold">La tua settimana</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-center">
            <thead className="text-[0.85em] text-muted">
              <tr>
                <th className="py-2 text-left font-medium">Gioco</th>
                {days.map((d, i) => <th key={d} className={`py-2 font-medium ${d === today ? "text-accent" : ""}`}>{WEEKDAYS[i]} {Number(d.slice(8))}</th>)}
              </tr>
            </thead>
            <tbody>
              {GAME_IDS.map((g) => (
                <tr key={g} className="border-t border-line">
                  <td className="py-2 text-left"><span className="inline-flex items-center gap-2">{(() => { const I = GAMES[g].icon; return <I size={15} className="text-muted" aria-hidden />; })()} {GAMES[g].title}</span></td>
                  {days.map((d) => {
                    const r = state.games.results[`${g}:${d}`];
                    return <td key={d} className="py-2 tabular-nums">{r ? <span className={r.solved ? "font-semibold text-primary" : "text-muted"}>{r.points}</span> : d <= today ? <span className="text-muted">·</span> : ""}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <label className="flex items-center gap-2 text-[0.95em]">
          <input type="checkbox" className="h-4 w-4" checked={state.games.shareScores} onChange={(e) => toggleShare(e.target.checked)} />
          Partecipa alle classifiche con gli altri utenti (nome mostrato: <b>{displayName(state, session?.user.user_metadata)}</b>, si cambia in Impostazioni › Profilo)
        </label>
      </section>

      <section className="card flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1">
          <h2 className="font-semibold">Altri giochi sul web</h2>
          <p className="text-[0.9em] text-muted">Se ti piace «Dove e quando», c&apos;è anche TimeGuessr: si gioca sul loro sito.</p>
        </div>
        <a className="btn" href="https://timeguessr.com" target="_blank" rel="noreferrer">
          Apri TimeGuessr <ExternalLink size={15} />
        </a>
      </section>
    </div>
  );
}
