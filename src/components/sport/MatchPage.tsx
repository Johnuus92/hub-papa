"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ExternalLink, MapPin, Play, RefreshCw, Tv, Users, Whistle, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { leagueOf, roleIt, tvFor, type MatchDetail, type MatchPlayer, type PastGame } from "@/lib/sport";
import type { Highlight, TableX } from "@/lib/sportdata/model";
import { compHref, linkable, playerHref, teamHref } from "@/lib/sportdata/links";
import { compPage } from "@/lib/sportdata";
import { findSofaEvent, sofaEnrich, sofaMatch } from "@/lib/sofascore";
import { Crest, LiveDot } from "./MatchRow";
import { json } from "./useSport";
import { Table } from "./StandingsTab";
import { EventMark, Face, Rating } from "./match/bits";
import Momentum from "./match/Momentum";
import Pitch from "./match/Pitch";
import Stats from "./match/Stats";
import { FavStar, NotifyBell } from "./hub/Marks";

const TABS = [
  { id: "partita", label: "Dettagli" },
  { id: "formazioni", label: "Formazioni" },
  { id: "statistiche", label: "Statistiche" },
  { id: "precedenti", label: "Precedenti" },
  { id: "classifica", label: "Classifica" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Pagina /sport/partita: accetta ?id=s:123 (Sofascore), ?id=e:ita.1:740 o il vecchio ?l=ita.1&id=740 (ESPN). */
export default function MatchPage() {
  const params = useSearchParams();
  const raw = params.get("id") ?? "";
  const l = params.get("l");
  const id = l && /^\d+$/.test(raw) ? `e:${l}:${raw}` : raw;
  return (
    <div className="page flex flex-col gap-4">
      <Link href="/sport" className="btn self-start">
        <ArrowLeft size={16} /> Sport
      </Link>
      <MatchView id={id} />
    </div>
  );
}

/** Scheda partita: punteggio, momentum, cronaca, highlights, formazioni sul campo, statistiche, precedenti e classifica. */
export function MatchView({ id, compact }: { id: string; compact?: boolean }) {
  const { state } = useHub();
  const [base, setBase] = useState<MatchDetail | null>(null);
  const [sofa, setSofa] = useState<Partial<MatchDetail> | null>(null);
  const [sofaErr, setSofaErr] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<TabId>("partita");
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<{ p: MatchPlayer; side: "home" | "away" } | null>(null);
  const espn = id.startsWith("e:") ? id.split(":") : null;
  const useSofa = state.sport.sofa !== false && (!espn || leagueOf(espn[1])?.sport === "soccer");

  const load = useCallback(async () => {
    if (!id) return;
    setBusy(true);
    try {
      if (id.startsWith("s:")) setBase(await sofaMatch(id));
      else if (espn) {
        const d = await json<MatchDetail>(`/api/sport?op=summary&league=${encodeURIComponent(espn[1])}&id=${encodeURIComponent(espn[2])}`);
        const pre = (t: MatchDetail["home"]) => ({ ...t, id: `e:${espn[1]}:${t.id}` });
        setBase({ ...d, id, compId: `e:${espn[1]}`, home: pre(d.home), away: pre(d.away), sport: leagueOf(espn[1])?.sport === "basketball" ? "basket" : leagueOf(espn[1])?.sport === "football" ? "football-americano" : "calcio" });
      } else throw new Error("Partita non valida");
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- espn deriva da id
  }, [id, setBase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carica la partita
    setTab("partita");
    void load();
  }, [load]);
  const live = base?.state === "in";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => void load(), 30000);
    return () => clearInterval(t);
  }, [live, load]);

  // partita ESPN: si aggiungono i dati di Sofascore, se risponde
  useEffect(() => {
    if (!base || !useSofa || base.source === "sofascore") return;
    let dead = false;
    // se la partita si trova su Sofascore si usa la sua scheda completa; altrimenti solo i dati in più
    findSofaEvent(base)
      .then(async (sid) => {
        if (!sid) throw new Error("partita non trovata su Sofascore");
        const full = await sofaMatch(`s:${sid}`);
        if (!dead) (setSofa({ ...full, id: base.id, venue: full.venue ?? base.venue }), setSofaErr(""));
      })
      .catch(() => sofaEnrich(base).then((d) => !dead && (setSofa(d), setSofaErr(""))))
      .catch((e: Error) => !dead && setSofaErr(e.message));
    return () => {
      dead = true;
    };
  }, [base, useSofa]);
  const m: MatchDetail | null = base && sofa && useSofa && base.source !== "sofascore" ? { ...base, ...sofa } : base;

  // foto dei giocatori che mancano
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

  if (err) return <p className="card text-muted">{err}</p>;
  if (!m) return <p className="card text-muted">Carico la partita…</p>;

  const when = new Date(m.date).toLocaleString("it-IT", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  const tv = tvFor(state, m.compId ?? m.league);
  const scorers = (side: "home" | "away") =>
    m.events
      .filter((e) => (e.kind === "gol" || e.kind === "rigore" ? e.side === side : e.kind === "autogol" ? e.side !== side && e.side : false))
      .map((e) => `${e.player ? e.player.split(" ").slice(-1)[0] : "Gol"} ${e.minute}${e.kind === "rigore" ? " (rig.)" : e.kind === "autogol" ? " (aut.)" : ""}`);
  const tabs = TABS.filter((t) => (t.id === "formazioni" ? m.lineups.length > 0 : t.id === "precedenti" ? m.h2h.length + m.form.length > 0 || !!m.duel : t.id === "statistiche" ? m.stats.length + m.shots.length > 0 : true));
  const sport = m.sport ?? "calcio";

  return (
    <div className="flex flex-col gap-4">
      <section className="card relative flex flex-col items-center gap-3 text-center">
        <div className="absolute right-3 top-3 flex items-center gap-1">
          {m.state !== "post" && <NotifyBell f={{ id: m.id, kind: "match", name: `${m.home.name} – ${m.away.name}`, sport, date: m.date }} />}
          <button className="btn-icon" onClick={() => void load()} aria-label="Aggiorna" disabled={busy}>
            <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
          </button>
        </div>
        <p className="px-16 text-[0.9em] text-muted first-letter:uppercase">
          {m.compId && linkable(m.compId) || m.compId?.startsWith("s:") || m.compId?.startsWith("e:") ? (
            <Link href={compHref(m.compId!)} className="font-medium text-foreground hover:underline">
              {m.competition}
            </Link>
          ) : (
            m.competition
          )}
          {m.round && ` · ${m.round}`} · {when}
        </p>
        <div className={`grid w-full grid-cols-[1fr_auto_1fr] items-start gap-3 ${compact ? "" : "max-w-3xl"}`}>
          {(["home", "away"] as const).map((sd, i) => {
            const t = m[sd];
            const sc = scorers(sd);
            const body = (
              <>
                <Crest src={t.logo} name={t.name} size={compact ? 52 : 64} />
                <span className="text-[1.05em] font-semibold leading-tight">{t.name}</span>
              </>
            );
            return (
              <div key={sd} className={`flex flex-col items-center gap-1.5 ${i ? "order-3" : ""}`}>
                {linkable(t.id) ? (
                  <Link href={teamHref(t.id)} className="flex flex-col items-center gap-1.5 rounded-xl p-1 hover:bg-hover">
                    {body}
                  </Link>
                ) : (
                  body
                )}
                <FavStar f={{ id: t.id, kind: "team", name: t.name, logo: t.logo, sport }} size={16} />
                {sc.length > 0 && <span className="text-[0.82em] leading-snug text-muted">{sc.join(", ")}</span>}
              </div>
            );
          })}
          <div className="order-2 flex flex-col items-center gap-1 pt-3">
            <span className={`text-[2.4em] font-bold leading-none tabular-nums ${live ? "text-critical" : ""}`}>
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
          ? base?.source === "sofascore"
            ? "Dati da Sofascore (fonte non ufficiale)."
            : "Voti, momentum, tiri e statistiche da Sofascore (fonte non ufficiale); il resto da ESPN."
          : useSofa && sofaErr
            ? `Dati da ESPN; Sofascore non ha risposto (${sofaErr}), quindi voti e momentum sono stime dell'hub.`
            : "Dati da ESPN; voti e momentum sono stime dell'hub."}
      </p>

      {tab === "partita" && (
        <>
          {!!m.highlights?.length && <Highlights list={m.highlights} />}
          <Momentum m={m} />
          <div className={`grid gap-4 ${compact ? "" : "xl:grid-cols-2"}`}>
            <Timeline m={m} />
            <section className="card">
              <h2 className="mb-3 font-semibold">In breve</h2>
              {!m.stats.length ? (
                <p className="text-muted">{m.state === "pre" ? "Le statistiche arrivano a partita iniziata." : "Statistiche non disponibili."}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {m.stats.filter((s) => s.group === "Generale").slice(0, 8).map((s) => (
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

/** Highlights ufficiali: YouTube nel lettore dell'hub, i video diretti in una finestra, gli altri sul sito d'origine. */
export function Highlights({ list, title = "Highlights" }: { list: Highlight[]; title?: string }) {
  const { play } = usePlayer();
  const [video, setVideo] = useState<Highlight | null>(null);
  return (
    <section className="card">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.slice(0, 24).map((h, i) => {
          const inApp = !!(h.youtube || h.video);
          const open = () => (h.youtube ? play({ kind: "youtube", videoId: h.youtube, title: h.title, subtitle: h.subtitle }) : setVideo(h));
          const inner = (
            <>
              <span className="relative block aspect-video overflow-hidden rounded-xl bg-hover">
                {/* eslint-disable-next-line @next/next/no-img-element -- anteprima dalla fonte */}
                {h.thumb && <img src={h.thumb} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" loading="lazy" />}
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white">{inApp ? <Play size={20} fill="currentColor" /> : <ExternalLink size={18} />}</span>
                </span>
              </span>
              <span className="mt-1.5 block text-[0.92em] font-medium leading-snug">{h.title}</span>
              {h.subtitle && <span className="block text-[0.8em] text-muted">{h.subtitle}</span>}
            </>
          );
          return (
            <li key={i}>
              {inApp ? (
                <button className="w-full text-left" onClick={open}>{inner}</button>
              ) : (
                <a href={h.url} target="_blank" rel="noreferrer" className="block">{inner}</a>
              )}
            </li>
          );
        })}
      </ul>
      {video?.video && (
        <div className="fixed inset-0 z-[4000] flex items-center justify-center bg-black/70 p-4" onClick={() => setVideo(null)}>
          <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between text-white">
              <span className="font-semibold">{video.title}</span>
              <button className="btn-icon" onClick={() => setVideo(null)} aria-label="Chiudi"><X size={15} /></button>
            </div>
            <video src={video.video} controls autoPlay className="w-full rounded-xl bg-black" />
          </div>
        </div>
      )}
    </section>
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
  const wins = (name: string) => m.duel ? (name === m.home.name ? m.duel.home : m.duel.away) : m.h2h.filter((g) => { const [h, a] = g.score.split("-").map(Number); return (g.home === name && h > a) || (g.away === name && a > h); }).length;
  const draws = m.duel ? m.duel.draws : m.h2h.filter((g) => { const [h, a] = g.score.split("-").map(Number); return h === a; }).length;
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
                {f.games.filter((g) => g.home).map((g, i) => (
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
      {(m.h2h.length > 0 || m.duel) && (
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
  const [t, setT] = useState<TableX[] | null>(null);
  const [err, setErr] = useState("");
  const cid = m.compId ?? `e:${m.league}`;
  useEffect(() => {
    compPage(cid)
      .then((d) => (d.tables.length ? setT(d.tables) : setErr("Classifica non disponibile per questa competizione")))
      .catch((e: Error) => setErr(e.message));
  }, [cid]);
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
        {p.id.startsWith("s:") && (
          <Link href={playerHref(p.id)} className="chip mt-3 inline-flex">Scheda completa del giocatore</Link>
        )}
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
