"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Maximize2, Minimize2, RefreshCw, Settings } from "lucide-react";
import { useHub } from "@/lib/store";
import { SPORTS, sportOf, type Comp, type Ev } from "@/lib/sportdata/model";
import { dayEvents, type DayResult } from "@/lib/sportdata";
import { compHref, matchHref, teamHref } from "@/lib/sportdata/links";
import { Crest, LiveDot } from "./MatchRow";
import { EvGroups } from "./hub/EvList";
import { FavStar } from "./hub/Marks";
import { MatchView } from "./MatchPage";
import SportSettings from "./SportSettings";

const romeIso = (t: number) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const shift = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const VISTE = [
  { id: "tutto", label: "Tutto" },
  { id: "preferiti", label: "Preferiti" },
  { id: "competizioni", label: "Competizioni" },
] as const;

/** Sport, in stile app di risultati: sport in alto, partite del giorno per competizione, partita aperta a lato. */
export default function SportPage() {
  const params = useSearchParams();
  const router = useRouter();
  const { state, update } = useHub();
  const vista = params.get("vista") ?? "tutto";
  const sportKey = params.get("s") ?? state.sport.lastSport ?? "calcio";
  const sport = sportOf(sportKey);
  const [today, setToday] = useState("");
  const day = params.get("d") ?? today;
  const selected = params.get("p") ?? "";
  const [res, setRes] = useState<DayResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [onlyLive, setOnlyLive] = useState(false);
  const [onlyComp, setOnlyComp] = useState("");
  const [wide, setWide] = useState(true);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data di oggi e larghezza, solo lato client
    setToday(romeIso(Date.now()));
    const mq = window.matchMedia("(min-width: 1024px)");
    setWide(mq.matches);
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const go = useCallback(
    (p: Record<string, string | null>) => {
      const q = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(p)) if (v === null || v === "") q.delete(k); else q.set(k, v);
      router.replace(`/sport${q.size ? `?${q}` : ""}`, { scroll: false });
    },
    [params, router],
  );

  const load = useCallback(async () => {
    if (!day) return;
    setBusy(true);
    setRes({ ...(await dayEvents(sportKey, day)), at: Date.now() } as Awaited<ReturnType<typeof dayEvents>>);
    setBusy(false);
  }, [day, sportKey]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- partite del giorno
    setRes(null);
    setOnlyComp("");
    void load();
  }, [load]);
  const anyLive = !!res?.events.some((e) => e.state === "in");
  // partite che stanno per iniziare: si ricontrolla spesso anche prima del calcio d'inizio
  const soon = !!res?.events.some((e) => e.state === "pre" && Math.abs(new Date(e.date).getTime() - (res as { at?: number }).at!) < 30 * 60 * 1000);
  useEffect(() => {
    const every = anyLive ? 15_000 : soon ? 30_000 : 120_000;
    const t = setInterval(() => document.visibilityState === "visible" && void load(), every);
    const wake = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [anyLive, soon, load]);

  const favTeams = useMemo(() => new Set((state.sport.favs ?? []).filter((f) => f.kind === "team").map((f) => f.id)), [state.sport.favs]);
  const favComps = useMemo(() => new Set((state.sport.favs ?? []).filter((f) => f.kind === "comp").map((f) => f.id)), [state.sport.favs]);
  const all = useMemo(() => res?.events ?? [], [res]);
  const comps = useMemo(() => {
    const m = new Map<string, Comp & { n: number }>();
    for (const e of all) m.set(e.comp.id, { ...e.comp, n: (m.get(e.comp.id)?.n ?? 0) + 1 });
    return [...m.values()].sort((a, b) => Number(favComps.has(b.id)) - Number(favComps.has(a.id)) || (b.priority ?? 0) - (a.priority ?? 0) || a.name.localeCompare(b.name, "it"));
  }, [all, favComps]);
  const isFavEv = (e: Ev) => favTeams.has(e.home.id) || favTeams.has(e.away.id) || favComps.has(e.comp.id);
  const shown = all.filter((e) => (!onlyLive || e.state === "in") && (!onlyComp || e.comp.id === onlyComp) && (vista !== "preferiti" || isFavEv(e)));
  const liveCount = all.filter((e) => e.state === "in").length;

  // partita a lato: quella scelta, altrimenti la prima in corso tra i preferiti, poi la prima in corso, poi la prima del giorno
  const auto = useMemo(() => {
    if (!wide || !all.length) return "";
    const top = [...all].sort((a, b) => (b.comp.priority ?? 0) - (a.comp.priority ?? 0));
    return (top.find((e) => e.state === "in" && isFavEv(e)) ?? top.find(isFavEv) ?? top.find((e) => e.state === "in") ?? top[0]).id;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isFavEv dipende dai preferiti già nelle dipendenze
  }, [all, wide, favTeams, favComps]);
  const openId = selected || auto;
  // dettaglio allargato a tutta la pagina (la colonna delle partite si nasconde)
  const [full, setFull] = useState(false);
  const open = (e: Ev) => (wide ? go({ p: e.id }) : router.push(matchHref(e.id)));

  if (vista === "impostazioni") return <SportSettings />;

  const pickSport = (k: string) => {
    update((s) => ({ ...s, sport: { ...s.sport, lastSport: k } }));
    go({ s: k, p: null });
  };
  const days = day ? [-2, -1, 0, 1, 2].map((n) => shift(day, n)) : [];
  const favList = (state.sport.favs ?? []).filter((f) => f.sport === sportKey);

  return (
    <div className="page flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Sport</h1>
        <Link href="/sport?vista=impostazioni" className="btn">
          <Settings size={16} /> Impostazioni
        </Link>
      </header>

      <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-frame p-1.5 text-frame-fg" aria-label="Sport">
        {SPORTS.filter((s) => s.main || s.key === sportKey).map((s) => (
          <button key={s.key} onClick={() => pickSport(s.key)} aria-pressed={s.key === sportKey} className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 font-semibold ${s.key === sportKey ? "bg-white text-neutral-900" : "hover:bg-frame-hover"}`}>
            <s.icon size={16} aria-hidden /> {s.name}
          </button>
        ))}
        <select className="rounded-full bg-frame-hover px-3 py-1.5 font-semibold text-frame-fg outline-none" value="" onChange={(e) => e.target.value && pickSport(e.target.value)} aria-label="Altri sport">
          <option value="">Altri sport…</option>
          {SPORTS.filter((s) => !s.main).map((s) => (
            <option key={s.key} value={s.key}>{s.name}</option>
          ))}
        </select>
      </nav>

      {/* su schermo largo le due colonne scorrono ognuna per conto suo, dentro l'altezza della finestra */}
      <div className={`grid items-start gap-4 ${wide && full ? "" : "lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]"} ${wide ? "lg:sticky lg:top-2 lg:h-[calc(100dvh-5.5rem)] lg:items-stretch" : ""}`}>
        <section className={`card flex flex-col p-0 ${wide ? "lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain" : ""} ${wide && full ? "hidden" : ""}`} aria-label="Partite">
          <div className="flex items-center gap-1 border-b border-line px-3 pt-2">
            {VISTE.map((v) => (
              <button key={v.id} onClick={() => go({ vista: v.id === "tutto" ? null : v.id })} className={`border-b-2 px-3 py-2 font-semibold ${vista === v.id ? "border-primary text-primary" : "border-transparent text-muted hover:text-foreground"}`}>
                {v.label}
              </button>
            ))}
            <span className="flex-1" />
            <button className="btn-icon" onClick={() => void load()} aria-label="Aggiorna" disabled={busy}>
              <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
            </button>
          </div>

          <div className="flex flex-col gap-2 border-b border-line p-3">
            <div className="flex items-center gap-1">
              <button className="btn-icon shrink-0" aria-label="Giorno precedente" onClick={() => go({ d: shift(day, -1), p: null })}><ChevronLeft size={16} /></button>
              <div className="grid flex-1 grid-cols-5 gap-1">
                {days.map((d) => {
                  const dt = new Date(d + "T12:00:00");
                  return (
                    <button key={d} onClick={() => go({ d: d === today ? null : d, p: null })} className={`flex flex-col items-center rounded-xl py-1 ${d === day ? "bg-foreground text-background" : "hover:bg-hover"}`}>
                      <span className="text-[0.72em] uppercase opacity-75">{d === today ? "Oggi" : dt.toLocaleDateString("it-IT", { weekday: "short" })}</span>
                      <span className="text-[0.92em] font-semibold tabular-nums">{dt.toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</span>
                    </button>
                  );
                })}
              </div>
              <button className="btn-icon shrink-0" aria-label="Giorno successivo" onClick={() => go({ d: shift(day, 1), p: null })}><ChevronRight size={16} /></button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className={`chip inline-flex items-center gap-1.5 ${onlyLive ? "chip-active" : ""}`} onClick={() => setOnlyLive(!onlyLive)}>
                <LiveDot /> In corso{liveCount ? ` (${liveCount})` : ""}
              </button>
              {day !== today && today && <button className="chip" onClick={() => go({ d: null, p: null })}>Oggi</button>}
              <label className="chip inline-flex cursor-pointer items-center gap-1.5">
                <CalendarDays size={14} />
                <input type="date" className="w-[8.5rem] bg-transparent outline-none" value={day} onChange={(e) => e.target.value && go({ d: e.target.value, p: null })} aria-label="Scegli il giorno" />
              </label>
              {vista !== "competizioni" && comps.length > 1 && (
                <select className="input max-w-[14rem] py-1" value={onlyComp} onChange={(e) => setOnlyComp(e.target.value)} aria-label="Filtra per competizione">
                  <option value="">Tutte le competizioni ({comps.length})</option>
                  {comps.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.country ? ` · ${c.country}` : ""} ({c.n})</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {res?.src === "e" && <p className="border-b border-line px-4 py-2 text-[0.8em] text-muted">Elenco partite da ESPN (competizioni principali); aprendo una partita i dettagli arrivano da Sofascore.</p>}
          {res?.src === null && <p className="px-4 py-6 text-muted">{res.note}</p>}
          {!res && <p className="px-4 py-6 text-muted">Carico le partite…</p>}

          {res && vista === "competizioni" && (
            <CompList comps={comps} favs={favList.filter((f) => f.kind === "comp")} />
          )}

          {res && vista !== "competizioni" && (
            <>
              {vista === "preferiti" && <FavStrip favs={favList} sport={sport.name} />}
              {res.src !== null && !shown.length && (
                <p className="px-4 py-6 text-muted">
                  {vista === "preferiti" ? "Nessuna partita dei tuoi preferiti in questo giorno." : onlyLive ? "Nessuna partita in corso." : "Nessuna partita in questo giorno."}
                </p>
              )}
              <EvGroups events={shown} fav={favTeams} favComps={favComps} selected={openId} onOpen={open} />
            </>
          )}
        </section>

        {wide && (
          <div className="relative min-h-0 min-w-0 overflow-y-auto overscroll-contain rounded-2xl" aria-label="Dettagli della partita">
            {openId && (
              <div className="sticky top-0 z-20 flex h-0 justify-end">
                <button
                  className="mr-2 mt-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-black/55 px-3 text-[0.8em] font-semibold text-white backdrop-blur hover:bg-black/75"
                  onClick={() => setFull(!full)}
                  aria-pressed={full}
                  title={full ? "Torna alle due colonne" : "Allarga il dettaglio a tutta la pagina"}
                >
                  {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />} {full ? "Riduci" : "Allarga"}
                </button>
              </div>
            )}
            {openId ? <MatchView key={openId} id={openId} compact /> : <p className="card text-muted">Scegli una partita per vederne i dettagli.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function FavStrip({ favs, sport }: { favs: { id: string; kind: string; name: string; logo?: string; sport: string }[]; sport: string }) {
  if (!favs.length)
    return <p className="border-b border-line px-4 py-3 text-[0.9em] text-muted">Tocca la stella accanto a una squadra o a una competizione ({sport.toLowerCase()}) per vederle qui.</p>;
  return (
    <div className="flex gap-2 overflow-x-auto border-b border-line px-3 py-3">
      {favs.map((f) => (
        <Link key={f.id} href={f.kind === "team" ? teamHref(f.id) : compHref(f.id)} className="flex w-20 shrink-0 flex-col items-center gap-1 rounded-xl p-1.5 text-center hover:bg-hover">
          <Crest src={f.logo} name={f.name} size={36} />
          <span className="line-clamp-2 text-[0.78em] leading-tight">{f.name}</span>
        </Link>
      ))}
    </div>
  );
}

function CompList({ comps, favs }: { comps: (Comp & { n: number })[]; favs: { id: string; name: string; logo?: string; sport: string }[] }) {
  const byCountry = new Map<string, (Comp & { n: number })[]>();
  for (const c of comps) byCountry.set(c.country ?? "Internazionale", [...(byCountry.get(c.country ?? "Internazionale") ?? []), c]);
  const row = (c: { id: string; name: string; logo?: string; sport: string }, n?: number) => (
    <li key={c.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-hover">
      <Crest src={c.logo} name={c.name} size={22} />
      <Link href={compHref(c.id)} className="min-w-0 flex-1 truncate hover:underline">{c.name}</Link>
      {n !== undefined && <span className="text-[0.8em] text-muted">{n} {n === 1 ? "partita" : "partite"}</span>}
      <FavStar f={{ id: c.id, kind: "comp", name: c.name, logo: c.logo, sport: c.sport }} size={16} />
    </li>
  );
  return (
    <div className="flex flex-col py-2">
      {favs.length > 0 && (
        <>
          <h3 className="px-4 pb-1 pt-2 text-[0.8em] font-semibold uppercase tracking-wide text-muted">Preferite</h3>
          <ul>{favs.map((f) => row(f))}</ul>
        </>
      )}
      {[...byCountry.entries()].sort((a, b) => Math.max(...b[1].map((c) => c.priority ?? 0)) - Math.max(...a[1].map((c) => c.priority ?? 0)) || a[0].localeCompare(b[0], "it")).map(([country, list]) => (
        <div key={country}>
          <h3 className="px-4 pb-1 pt-3 text-[0.8em] font-semibold uppercase tracking-wide text-muted">{country}</h3>
          <ul>{list.map((c) => row(c, c.n))}</ul>
        </div>
      ))}
      {!comps.length && <p className="px-4 py-4 text-muted">Nessuna competizione con partite in questo giorno.</p>}
    </div>
  );
}
