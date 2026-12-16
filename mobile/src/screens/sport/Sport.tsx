"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Settings, Star } from "lucide-react";
import { useHub } from "@/lib/store";
import { SPORTS, flagEmoji, sportOf, type Comp, type Ev } from "@/lib/sportdata/model";
import { dayEvents, type DayResult } from "@/lib/sportdata";
import { compHref, teamHref } from "@/lib/sportdata/links";
import { Crest } from "@/components/sport/MatchRow";
import Screen from "@m/ui/Screen";
import { BarButton, Empty, Loading, Row, Section, Segmented } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import { EvCell, LiveDot } from "./shared";

const romeIso = (t: number) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const shift = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
type Vista = "tutto" | "preferiti" | "competizioni";

/** Sport come un'app di risultati: sport e giorno in alto, partite per competizione; un tocco apre la partita. */
export default function Sport() {
  const { state, update } = useHub();
  const nav = useNav();
  const sportKey = state.sport.lastSport ?? "calcio";
  const sport = sportOf(sportKey);
  const [today] = useState(() => romeIso(Date.now()));
  const [day, setDay] = useState(today);
  const [vista, setVista] = useState<Vista>("tutto");
  const [res, setRes] = useState<(DayResult & { at?: number }) | null>(null);
  const [onlyLive, setOnlyLive] = useState(false);
  const daysRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await dayEvents(sportKey, day);
    setRes({ ...r, at: Date.now() });
  }, [day, sportKey]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- partite del giorno
    setRes(null);
    void load();
  }, [load]);
  const anyLive = !!res?.events.some((e) => e.state === "in");
  const soon = !!res?.events.some((e) => e.state === "pre" && Math.abs(new Date(e.date).getTime() - (res.at ?? 0)) < 30 * 60 * 1000);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && void load(), anyLive ? 15_000 : soon ? 30_000 : 120_000);
    return () => clearInterval(t);
  }, [anyLive, soon, load]);
  useEffect(() => {
    daysRef.current?.querySelector<HTMLElement>("[data-sel]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [day]);

  const favTeams = useMemo(() => new Set((state.sport.favs ?? []).filter((f) => f.kind === "team").map((f) => f.id)), [state.sport.favs]);
  const favComps = useMemo(() => new Set((state.sport.favs ?? []).filter((f) => f.kind === "comp").map((f) => f.id)), [state.sport.favs]);
  const all = useMemo(() => res?.events ?? [], [res]);
  const isFavEv = (e: Ev) => favTeams.has(e.home.id) || favTeams.has(e.away.id) || favComps.has(e.comp.id);
  const shown = all.filter((e) => (!onlyLive || e.state === "in") && (vista !== "preferiti" || isFavEv(e)));
  const liveCount = all.filter((e) => e.state === "in").length;
  const groups = useMemo(() => {
    const m = new Map<string, { comp: Comp; list: Ev[] }>();
    for (const e of shown) { const g = m.get(e.comp.id) ?? { comp: e.comp, list: [] }; g.list.push(e); m.set(e.comp.id, g); }
    return [...m.values()].sort((a, b) =>
      Number(favComps.has(b.comp.id)) - Number(favComps.has(a.comp.id)) ||
      Number(b.list.some((e) => favTeams.has(e.home.id) || favTeams.has(e.away.id))) - Number(a.list.some((e) => favTeams.has(e.home.id) || favTeams.has(e.away.id))) ||
      (b.comp.priority ?? 0) - (a.comp.priority ?? 0) || a.comp.name.localeCompare(b.comp.name, "it"));
  }, [shown, favComps, favTeams]);
  const pickSport = (k: string) => update((s) => ({ ...s, sport: { ...s.sport, lastSport: k } }));
  const favList = (state.sport.favs ?? []).filter((f) => f.sport === sportKey && f.kind !== "match");
  const days = Array.from({ length: 15 }, (_, i) => shift(today, i - 7));

  return (
    <Screen title="Sport" large onRefresh={load}
      right={<BarButton icon={Settings} label="Impostazioni sport" onPress={() => nav.push("/sport/impostazioni")} />}
      header={
        <div className="snap-x -mx-4 gap-2 px-4">
          {SPORTS.filter((s) => s.main || s.key === sportKey).map((s) => (
            <button key={s.key} onClick={() => pickSport(s.key)} aria-pressed={s.key === sportKey}
              className={`press flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 t-sub font-semibold ${s.key === sportKey ? "bg-ios-label text-ios-bg" : "bg-ios-cell"}`}>
              <s.icon size={15} aria-hidden /> {s.name}
            </button>
          ))}
          <label className="press relative flex items-center whitespace-nowrap rounded-full bg-ios-cell px-3.5 py-1.5 t-sub font-semibold text-tint">
            Altri…
            <select className="absolute inset-0 opacity-0" value="" onChange={(e) => e.target.value && pickSport(e.target.value)} aria-label="Altri sport">
              <option value="">Altri sport</option>
              {SPORTS.filter((s) => !s.main).map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
            </select>
          </label>
        </div>
      }
    >
      <div ref={daysRef} className="snap-x gap-1.5 px-4 pb-3">
        {days.map((d) => {
          const dt = new Date(d + "T12:00:00");
          const sel = d === day;
          return (
            <button key={d} data-sel={sel || undefined} onClick={() => setDay(d)} className={`press flex w-[3.4rem] shrink-0 flex-col items-center rounded-xl py-1.5 ${sel ? "bg-tint text-white" : "bg-ios-cell"}`}>
              <span className="t-cap2 uppercase opacity-80">{d === today ? "Oggi" : dt.toLocaleDateString("it-IT", { weekday: "short" })}</span>
              <span className="t-headline tabular-nums">{dt.getDate()}</span>
              <span className="t-cap2 opacity-80">{dt.toLocaleDateString("it-IT", { month: "short" })}</span>
            </button>
          );
        })}
        <label className="press relative flex w-[3.4rem] shrink-0 flex-col items-center justify-center rounded-xl bg-ios-cell text-tint">
          <CalendarDays size={20} />
          <span className="t-cap2">Altro</span>
          <input type="date" className="absolute inset-0 opacity-0" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Scegli il giorno" />
        </label>
      </div>
      <div className="flex items-center gap-2 px-4 pb-4">
        <Segmented className="flex-1" value={vista} onChange={setVista} options={[{ value: "tutto", label: "Tutto" }, { value: "preferiti", label: "Preferiti" }, { value: "competizioni", label: "Competizioni" }]} />
        <button onClick={() => setOnlyLive(!onlyLive)} aria-pressed={onlyLive} className={`press flex items-center gap-1.5 rounded-full px-3 py-1.5 t-sub font-semibold ${onlyLive ? "bg-ios-red text-white" : "bg-ios-cell"}`}>
          {!onlyLive && <LiveDot />} Live{liveCount ? ` ${liveCount}` : ""}
        </button>
      </div>

      {res?.src === "e" && <p className="px-8 pb-3 text-center t-foot text-ios-label2">Elenco da ESPN (competizioni principali); aprendo una partita i dettagli arrivano da Sofascore.</p>}
      {!res && <Loading text="Carico le partite…" />}
      {res?.src === null && <Section><div className="row-wrap"><Empty title="Nessun dato" text={res.note} /></div></Section>}

      {res && vista === "preferiti" && (
        <Section header="I tuoi preferiti">
          {favList.length ? (
            <div className="snap-x gap-2 px-3 py-3">
              {favList.map((f) => (
                <button key={f.id} onClick={() => nav.push(f.kind === "team" ? teamHref(f.id) : compHref(f.id))} className="press flex w-20 shrink-0 flex-col items-center gap-1 text-center">
                  <Crest src={f.logo} name={f.name} size={40} />
                  <span className="line-clamp-2 t-cap leading-tight">{f.name}</span>
                </button>
              ))}
            </div>
          ) : <div className="row-wrap py-3 t-sub text-ios-label2">Apri una squadra o una competizione e tocca la stella ☆ per vederla qui.</div>}
        </Section>
      )}

      {res && vista === "competizioni" && <CompList events={all} favs={favList.filter((f) => f.kind === "comp")} />}

      {res && vista !== "competizioni" && res.src !== null && !groups.length && (
        <Section><div className="row-wrap"><Empty title={vista === "preferiti" ? "Nessuna partita dei preferiti" : onlyLive ? "Nessuna partita in corso" : "Nessuna partita"} text={`${sport.name}, ${new Date(day + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}.`} /></div></Section>
      )}
      {res && vista !== "competizioni" && groups.map(({ comp, list }) => {
        const live = list.filter((e) => e.state === "in").length;
        return (
          <Section key={comp.id} header={
            <button className="flex w-full items-center gap-2 text-left normal-case" onClick={() => nav.push(compHref(comp.id))}>
              <Crest src={comp.logo} name={comp.name} size={18} />
              <span className="min-w-0 flex-1 truncate font-semibold text-ios-label">{comp.name}{comp.country ? <span className="font-normal text-ios-label2"> · {flagEmoji(comp.flag)} {comp.country}</span> : null}</span>
              {favComps.has(comp.id) && <Star size={13} className="text-[#ffcc00]" fill="currentColor" />}
              {live > 0 && <span className="rounded-full bg-ios-red px-1.5 t-cap2 font-bold text-white">{live} live</span>}
            </button>
          }>
            {[...list].sort((a, b) => a.date.localeCompare(b.date)).map((e) => <EvCell key={e.id} e={e} fav={favTeams} />)}
          </Section>
        );
      })}
      <p className="px-8 pb-6 text-center t-foot text-ios-label2">Scorri una partita verso destra per gli avvisi; tieni premuto per altre azioni.</p>
    </Screen>
  );
}

function CompList({ events, favs }: { events: Ev[]; favs: { id: string; name: string; logo?: string }[] }) {
  const nav = useNav();
  const m = new Map<string, Comp & { n: number }>();
  for (const e of events) m.set(e.comp.id, { ...e.comp, n: (m.get(e.comp.id)?.n ?? 0) + 1 });
  const byCountry = new Map<string, (Comp & { n: number })[]>();
  for (const c of m.values()) byCountry.set(c.country ?? "Internazionale", [...(byCountry.get(c.country ?? "Internazionale") ?? []), c]);
  const sorted = [...byCountry.entries()].sort((a, b) => Math.max(...b[1].map((c) => c.priority ?? 0)) - Math.max(...a[1].map((c) => c.priority ?? 0)) || a[0].localeCompare(b[0], "it"));
  return (
    <>
      {favs.length > 0 && (
        <Section header="Preferite">
          {favs.map((f) => <Row key={f.id} leading={<Crest src={f.logo} name={f.name} size={26} />} title={f.name} chevron onPress={() => nav.push(compHref(f.id))} />)}
        </Section>
      )}
      {sorted.map(([country, list]) => (
        <Section key={country} header={country}>
          {list.map((c) => <Row key={c.id} leading={<Crest src={c.logo} name={c.name} size={26} />} title={c.name} value={`${c.n} ${c.n === 1 ? "partita" : "partite"}`} chevron onPress={() => nav.push(compHref(c.id))} />)}
        </Section>
      ))}
      {!m.size && <Section><div className="row-wrap"><Empty title="Nessuna competizione in questo giorno" /></div></Section>}
    </>
  );
}
