"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MapPin, RefreshCw, Tv, Users, Whistle, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { leagueOf, roleIt, tvFor, type MatchDetail, type MatchPlayer, type PastGame, type StandingTable } from "@/lib/sport";
import { Crest, LiveDot } from "./MatchRow";
import { json } from "./useSport";
import { sofaEnrich } from "@/lib/sofascore";
import { NO_TABLE, Table } from "./StandingsTab";
import { EventMark, Face, Rating } from "./match/bits";
import Momentum from "./match/Momentum";
import Pitch from "./match/Pitch";
import Stats from "./match/Stats";

const TABS = [
  { id: "partita", label: "Partita" },
  { id: "formazioni", label: "Formazioni" },
  { id: "statistiche", label: "Statistiche" },
  { id: "precedenti", label: "Precedenti" },
  { id: "classifica", label: "Classifica" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Scheda partita: punteggio, momentum, cronaca, formazioni sul campo, statistiche, precedenti e classifica. */
export default function MatchPage() {
  const params = useSearchParams();
  const league = params.get("l") ?? "";
  const id = params.get("id") ?? "";
  const { state } = useHub();
  const [base, setBase] = useState<MatchDetail | null>(null);
  const [sofa, setSofa] = useState<Partial<MatchDetail> | null>(null);
  const [sofaErr, setSofaErr] = useState("");
  const useSofa = state.sport.sofa !== false && leagueOf(league)?.sport === "soccer";
  const m: MatchDetail | null = base && sofa && useSofa ? { ...base, ...sofa } : base;
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<TabId>("partita");
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<{ p: MatchPlayer; side: "home" | "away" } | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setBase(await json<MatchDetail>(`/api/sport?op=summary&league=${encodeURIComponent(league)}&id=${encodeURIComponent(id)}`));
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }, [league, id, setBase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carica la partita
    void load();
  }, [load]);
  const live = base?.state === "in";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => void load(), 30000);
    return () => clearInterval(t);
  }, [live, load]);

  // dati avanzati da Sofascore, a ogni aggiornamento della partita
  useEffect(() => {
    if (!base || !useSofa) return;
    let dead = false;
    sofaEnrich(base)
      .then((d) => !dead && (setSofa(d), setSofaErr("")))
      .catch((e: Error) => !dead && setSofaErr(e.message));
    return () => {
      dead = true;
    };
  }, [base, useSofa]);

  // foto dei giocatori che mancano: una sola richiesta per partita
  const missing = (m?.lineups ?? []).flatMap((l) => [...l.starters, ...l.bench]).filter((p) => !p.photo).map((p) => p.name).sort().join("|");
  useEffect(() => {
    if (!missing) return;
    let dead = false;
    json<Record<string, string>>(`/api/sport?op=photos&names=${encodeURIComponent(missing)}`)
      .then((d) => !dead && setPhotos(d))
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [missing]);

  const back = (
    <Link href="/sport?vista=risultati" className="btn self-start">
      <ArrowLeft size={16} /> Risultati
    </Link>
  );
  if (err) return <div className="page flex flex-col gap-4">{back}<p className="card text-muted">{err}</p></div>;
  if (!m) return <div className="page flex flex-col gap-4">{back}<p className="card text-muted">Carico la partita…</p></div>;

  const when = new Date(m.date).toLocaleString("it-IT", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  const tv = tvFor(state, m.league);
  const scorers = (side: "home" | "away") =>
    m.events
      .filter((e) => (e.kind === "gol" || e.kind === "rigore" ? e.side === side : e.kind === "autogol" ? e.side !== side && e.side : false))
      .map((e) => `${e.player ? e.player.split(" ").slice(-1)[0] : "Gol"} ${e.minute}${e.kind === "rigore" ? " (rig.)" : e.kind === "autogol" ? " (aut.)" : ""}`);
  const tabs = TABS.filter((t) => (t.id === "formazioni" ? m.lineups.length > 0 : t.id === "precedenti" ? m.h2h.length + m.form.length > 0 : t.id === "classifica" ? !NO_TABLE.has(m.league) : true));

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
        <div className="grid w-full max-w-3xl grid-cols-[1fr_auto_1fr] items-start gap-4">
          {(["home", "away"] as const).map((sd, i) => {
            const t = m[sd];
            const sc = scorers(sd);
            return (
              <div key={sd} className={`flex flex-col items-center gap-2 ${i ? "order-3" : ""}`}>
                <Crest src={t.logo} name={t.name} size={64} />
                <span className="text-[1.1em] font-semibold">{t.name}</span>
                {sc.length > 0 && <span className="text-[0.82em] leading-snug text-muted">{sc.join(", ")}</span>}
              </div>
            );
          })}
          <div className="order-2 flex flex-col items-center gap-1 pt-3">
            <span className={`text-[2.6em] font-bold leading-none tabular-nums ${live ? "text-critical" : ""}`}>
              {m.home.score !== undefined ? `${m.home.score} - ${m.away.score ?? 0}` : "–"}
            </span>
            <span className={`flex items-center gap-1.5 text-[0.95em] ${live ? "font-semibold text-critical" : "text-muted"}`}>
              {live && <LiveDot />}
              {m.state === "pre" ? `Inizio ${m.status}` : m.status}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[0.85em] text-muted">
          {m.venue && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {m.venue}</span>}
          {m.referee && <span className="inline-flex items-center gap-1"><Whistle size={13} /> {m.referee}</span>}
          {m.attendance && <span className="inline-flex items-center gap-1"><Users size={13} /> {m.attendance.toLocaleString("it-IT")} spettatori</span>}
          {tv && m.state !== "post" && <span className="inline-flex items-center gap-1.5 rounded-full bg-hover px-3 py-0.5 text-foreground"><Tv size={13} /> {tv}</span>}
        </div>
      </section>

      <nav className="flex flex-wrap gap-1.5" aria-label="Sezioni della partita">
        {tabs.map((t) => (
          <button key={t.id} className={`chip px-4 py-1.5 ${tab === t.id ? "chip-active" : ""}`} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <p className="-mt-2 text-[0.8em] text-muted">
        {m.source === "sofascore"
          ? "Voti, momentum, tiri e statistiche da Sofascore (fonte non ufficiale); il resto da ESPN."
          : useSofa && sofaErr
            ? `Dati da ESPN; Sofascore non ha risposto (${sofaErr}), quindi voti e momentum sono stime dell'hub.`
            : "Dati da ESPN; voti e momentum sono stime dell'hub."}
      </p>

      {tab === "partita" && (
        <>
          <Momentum m={m} />
          <div className="grid gap-4 xl:grid-cols-2">
            <Timeline m={m} />
            <section className="card">
              <h2 className="mb-3 font-semibold">In breve</h2>
              {!m.stats.length ? (
                <p className="text-muted">{m.state === "pre" ? "Le statistiche arrivano a partita iniziata." : "Statistiche non disponibili."}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {m.stats.filter((s) => s.group === "Generale").slice(0, 7).map((s) => (
                    <li key={s.label} className="grid grid-cols-[4rem_1fr_4rem] items-center text-[0.95em] tabular-nums">
                      <span className={s.hv > s.av ? "font-bold" : ""}>{s.home}</span>
                      <span className="text-center text-muted">{s.label}</span>
                      <span className={`text-right ${s.av > s.hv ? "font-bold" : ""}`}>{s.away}</span>
                    </li>
                  ))}
                </ul>
              )}
              {m.stats.length > 0 && <button className="chip mt-3" onClick={() => setTab("statistiche")}>Tutte le statistiche</button>}
            </section>
          </div>
        </>
      )}
      {tab === "formazioni" && <Pitch m={m} photos={photos} onPick={(p, side) => setPick({ p, side })} />}
      {tab === "statistiche" && <Stats m={m} />}
      {tab === "precedenti" && <History m={m} />}
      {tab === "classifica" && <MiniStandings m={m} />}

      {pick && <PlayerSheet p={pick.p} team={m[pick.side]} photo={photos[pick.p.name]} source={m.source} onClose={() => setPick(null)} />}
    </div>
  );
}

function Timeline({ m }: { m: MatchDetail }) {
  const events = [...m.events].reverse(); // dal più recente, come una cronaca
  return (
    <section className="card">
      <h2 className="mb-3 font-semibold">Momenti chiave</h2>
      {!events.length ? (
        <p className="text-muted">{m.state === "pre" ? "La partita non è ancora iniziata." : "Nessun evento disponibile."}</p>
      ) : (
        <ol className="flex flex-col">
          {events.map((e, i) => {
            const prev = events[i - 1];
            const ht = prev && parseInt(prev.minute) > 45 && parseInt(e.minute) <= 45 && !/\+/.test(prev.minute.slice(0, 3));
            return (
              <li key={i}>
                {ht && <p className="my-1 rounded-md bg-hover py-0.5 text-center text-[0.8em] font-semibold text-muted">Intervallo</p>}
                <div className={`flex items-center gap-3 border-t border-line py-2 ${i === 0 || ht ? "border-0" : ""} ${e.side === "away" ? "flex-row-reverse text-right" : ""}`}>
                  <span className="w-11 shrink-0 text-center text-[0.85em] font-semibold tabular-nums text-muted">{e.minute}</span>
                  <EventMark k={e.kind} />
                  <span className={`min-w-0 flex-1 ${e.kind === "gol" || e.kind === "rigore" || e.kind === "autogol" ? "font-semibold" : ""}`}>{e.text}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function ResultBadge({ r }: { r?: PastGame["result"] }) {
  if (!r) return null;
  const cls = r === "V" ? "bg-primary text-primary-fg" : r === "P" ? "bg-critical text-white" : "bg-hover text-muted";
  return <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[0.8em] font-bold ${cls}`} title={r === "V" ? "Vittoria" : r === "P" ? "Sconfitta" : "Pareggio"}>{r}</span>;
}

function History({ m }: { m: MatchDetail }) {
  const d = (s: string) => new Date(s).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
  const wins = (name: string) => m.h2h.filter((g) => { const [h, a] = g.score.split("-").map(Number); return (g.home === name && h > a) || (g.away === name && a > h); }).length;
  const draws = m.h2h.filter((g) => { const [h, a] = g.score.split("-").map(Number); return h === a; }).length;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {m.form.length > 0 && (
        <section className="card flex flex-col gap-4">
          <h2 className="font-semibold">Forma recente</h2>
          {m.form.map((f) => (
            <div key={f.side}>
              <h3 className="mb-2 flex items-center gap-2 font-medium">
                <Crest src={m[f.side].logo} name={m[f.side].name} size={20} /> {m[f.side].name}
                <span className="ml-auto flex gap-1">{[...f.games].reverse().map((g, i) => <ResultBadge key={i} r={g.result} />)}</span>
              </h3>
              <ul className="flex flex-col text-[0.92em]">
                {f.games.map((g, i) => (
                  <li key={i} className="flex items-center gap-3 border-t border-line py-1.5">
                    <span className="w-24 shrink-0 text-[0.85em] text-muted">{d(g.date)}</span>
                    <span className="min-w-0 flex-1 truncate">{g.home} – {g.away}</span>
                    <span className="font-semibold tabular-nums">{g.score}</span>
                    <ResultBadge r={g.result} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {m.h2h.length > 0 && (
        <section className="card">
          <h2 className="mb-3 font-semibold">Scontri diretti</h2>
          <div className="mb-3 grid grid-cols-3 gap-2 text-center">
            {[[m.home.name, wins(m.home.name)], ["Pareggi", draws], [m.away.name, wins(m.away.name)]].map(([l, v]) => (
              <div key={String(l)} className="rounded-xl bg-hover py-2">
                <div className="text-[1.5em] font-bold tabular-nums">{v}</div>
                <div className="truncate px-1 text-[0.8em] text-muted">{l === "Pareggi" ? l : `Vittorie ${l}`}</div>
              </div>
            ))}
          </div>
          <ul className="flex flex-col text-[0.92em]">
            {m.h2h.map((g, i) => (
              <li key={i} className="flex items-center gap-3 border-t border-line py-1.5">
                <span className="w-24 shrink-0 text-[0.85em] text-muted">{d(g.date)}</span>
                <span className="min-w-0 flex-1 truncate">{g.home} – {g.away}</span>
                <span className="font-semibold tabular-nums">{g.score}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function MiniStandings({ m }: { m: MatchDetail }) {
  const [t, setT] = useState<StandingTable[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    json<StandingTable[]>(`/api/sport?op=standings&league=${encodeURIComponent(m.league)}`).then(setT).catch((e: Error) => setErr(e.message));
  }, [m.league]);
  const fav = useMemo(() => new Set([m.home.id, m.away.id]), [m.home.id, m.away.id]);
  if (err) return <p className="card text-muted">{err}</p>;
  if (!t) return <p className="card text-muted">Carico la classifica…</p>;
  // nei gironi si mostra solo quello delle due squadre
  const mine = t.filter((x) => x.rows.some((r) => fav.has(r.team.id)));
  const list = mine.length ? mine : t;
  return <div className="flex max-w-5xl flex-col gap-4">{list.map((x) => <Table key={x.name} t={x} fav={fav} multi={list.length > 1} />)}</div>;
}

function PlayerSheet({ p, team, photo, source, onClose }: { p: MatchPlayer; team: MatchDetail["home"]; photo?: string; source?: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[4000] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-label={p.name} className="card w-full max-w-sm shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-4">
          <Face p={p} photo={photo} size={72} />
          <div className="min-w-0 flex-1">
            <h2 className="text-[1.2em] font-bold leading-tight">{p.name}</h2>
            <p className="flex items-center gap-1.5 text-[0.9em] text-muted">
              <Crest src={team.logo} name={team.name} size={16} /> {team.name}
            </p>
            <p className="text-[0.9em] text-muted">
              {roleIt(p)}
              {p.jersey && ` · maglia ${p.jersey}`}
            </p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Chiudi">
            <X size={15} />
          </button>
        </div>
        {p.rating !== undefined && (
          <p className="mt-4 flex items-center gap-2">
            <Rating r={p.rating} /> <span className="text-[0.85em] text-muted">{source === "sofascore" ? "voto Sofascore" : "voto stimato dall'hub"}</span>
          </p>
        )}
        <ul className="mt-3 flex flex-col text-[0.95em]">
          {p.subIn !== undefined && <li className="flex justify-between border-t border-line py-1.5"><span className="text-muted">Entrato</span><span>{p.subIn || "sì"}</span></li>}
          {p.subOut !== undefined && <li className="flex justify-between border-t border-line py-1.5"><span className="text-muted">Uscito</span><span>{p.subOut || "sì"}</span></li>}
          {p.stats.map((s) => (
            <li key={s.label} className="flex justify-between border-t border-line py-1.5">
              <span className="text-muted">{s.label}</span>
              <span className="font-semibold tabular-nums">{s.value}</span>
            </li>
          ))}
          {!p.stats.length && p.subIn === undefined && <li className="border-t border-line py-1.5 text-muted">{p.starter ? "Nessuna statistica ancora." : "Non è entrato in campo."}</li>}
        </ul>
      </div>
    </div>
  );
}
