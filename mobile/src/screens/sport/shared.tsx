"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, Star, StarOff } from "lucide-react";
import { useHub } from "@/lib/store";
import { hasBell, isFav, toggleBell, toggleFav } from "@/lib/sportdata/favs";
import type { Ev } from "@/lib/sportdata/model";
import { matchHref } from "@/lib/sportdata/links";
import type { SportFav } from "@/lib/types";
import { Crest } from "@/components/sport/MatchRow";
import { useNav } from "@m/nav/Navigator";
import { useLongPress } from "@m/ui/kit";
import { contextMenu, SwipeRow, toast } from "@m/ui/overlays";

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const [n, setN] = useState(0);
  useEffect(() => {
    let dead = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nuova richiesta
    setErr("");
    fn().then((d) => !dead && setData(d)).catch((e: Error) => !dead && setErr(e.message));
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dipendenze passate da chi chiama
  }, [...deps, n]);
  return { data, err, reload: () => setN((x) => x + 1) };
}

export const LiveDot = () => (
  <span className="relative inline-flex h-2 w-2" aria-hidden>
    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ios-red opacity-60" />
    <span className="relative inline-flex h-2 w-2 rounded-full bg-ios-red" />
  </span>
);

const hhmm = (d: Date) => d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

/** Riga partita: orario o minuto, squadre una sopra l'altra, punteggio. Scorri per la campanella, tieni premuto per il menu. */
export function EvCell({ e, fav, showDate, showComp }: { e: Ev; fav: Set<string>; showDate?: boolean; showComp?: boolean }) {
  const nav = useNav();
  const { state, update } = useHub();
  const live = e.state === "in";
  const bellF: SportFav = { id: e.id, kind: "match", name: `${e.home.name} – ${e.away.name}`, sport: e.sport, date: e.date };
  const bell = hasBell(state, e.id);
  const toggle = () => {
    if (!bell && "Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    update((s) => toggleBell(s, bellF));
    toast(bell ? "Avvisi disattivati" : "Ti avviso: inizio, gol e finale", bell ? BellOff : Bell);
  };
  const open = () => nav.push(matchHref(e.id));
  const ref = useRef<HTMLButtonElement>(null);
  const lp = useLongPress(() => contextMenu(ref.current, [
    { label: "Apri la partita", onPress: open },
    ...(e.state !== "post" ? [{ label: bell ? "Disattiva avvisi" : "Avvisami", icon: bell ? BellOff : Bell, onPress: toggle }] : []),
    { label: isFav(state, e.home.id) ? `Togli ${e.home.name} dai preferiti` : `${e.home.name} nei preferiti`, icon: Star, onPress: () => update((s) => toggleFav(s, { id: e.home.id, kind: "team", name: e.home.name, logo: e.home.logo, sport: e.sport })) },
    { label: isFav(state, e.away.id) ? `Togli ${e.away.name} dai preferiti` : `${e.away.name} nei preferiti`, icon: Star, onPress: () => update((s) => toggleFav(s, { id: e.away.id, kind: "team", name: e.away.name, logo: e.away.logo, sport: e.sport })) },
  ]));
  const team = (t: Ev["home"], o: Ev["home"]) => {
    const lost = e.state === "post" && (o.winner || (!t.winner && Number(t.score) < Number(o.score)));
    return (
      <span className={`flex items-center gap-2 ${lost ? "text-ios-label2" : ""}`}>
        <Crest src={t.logo} name={t.name} size={20} />
        <span className={`min-w-0 flex-1 truncate ${fav.has(t.id) ? "font-semibold" : ""}`}>{t.name}</span>
        <span className={`w-7 text-right font-semibold tabular-nums ${live ? "text-ios-red" : ""}`}>{t.score ?? ""}</span>
      </span>
    );
  };
  const d = new Date(e.date);
  const body = (
    <button ref={ref} className="row row-tap w-full gap-3 py-2 text-left" onClick={lp.wrap(open)} {...lp.handlers}>
      <span className={`flex w-12 shrink-0 flex-col t-foot leading-tight tabular-nums ${live ? "font-semibold text-ios-red" : "text-ios-label2"}`}>
        {showDate && <span>{d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })}</span>}
        <span className="flex items-center gap-1">{live && <LiveDot />}{e.state === "pre" ? hhmm(d) : e.status}</span>
        {e.state === "post" && !showDate && <span>{hhmm(d)}</span>}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {showComp && <span className="truncate t-cap text-ios-label2">{e.comp.name}{e.round ? ` · ${e.round}` : ""}</span>}
        {team(e.home, e.away)}
        {team(e.away, e.home)}
      </span>
      {bell && <Bell size={14} className="shrink-0 text-tint" aria-label="Avvisi attivi" />}
    </button>
  );
  if (e.state === "post") return body;
  return <SwipeRow left={[{ label: bell ? "Togli" : "Avvisami", color: "var(--ios-orange)", icon: bell ? BellOff : Bell, onPress: toggle }]}>{body}</SwipeRow>;
}

/** Stella e campanella nella barra in alto. */
export function FavButtons({ f }: { f: SportFav }) {
  const { state, update } = useHub();
  const fav = isFav(state, f.id);
  const bell = hasBell(state, f.id);
  return (
    <div className="flex items-center">
      <button className="tap p-2" aria-label={fav ? "Togli dai preferiti" : "Aggiungi ai preferiti"} aria-pressed={fav}
        onClick={() => { update((s) => toggleFav(s, f)); toast(fav ? "Tolto dai preferiti" : "Aggiunto ai preferiti", fav ? StarOff : Star); }}>
        <Star size={22} className={fav ? "text-[#ffcc00]" : "text-tint"} fill={fav ? "currentColor" : "none"} />
      </button>
      <button className="tap p-2 text-tint" aria-label={bell ? "Disattiva avvisi" : "Avvisami per le partite"} aria-pressed={bell}
        onClick={() => {
          if (!bell && "Notification" in window && Notification.permission === "default") void Notification.requestPermission();
          update((s) => toggleBell(s, f));
          toast(bell ? "Avvisi disattivati" : "Ti avviso per ogni partita", bell ? BellOff : Bell);
        }}>
        {bell ? <Bell size={22} fill="currentColor" /> : <Bell size={22} />}
      </button>
    </div>
  );
}

export const SrcNote = ({ s }: { s: "s" | "e" }) => <p className="px-8 pb-6 text-center t-foot text-ios-label2">{s === "s" ? "Dati da Sofascore (fonte non ufficiale)." : "Sofascore non risponde: dati da ESPN, più limitati."}</p>;
