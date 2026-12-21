"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { flagEmoji, type Comp, type Ev } from "@/lib/sportdata/model";
import { compHref } from "@/lib/sportdata/links";
import { Crest, LiveDot } from "../MatchRow";
import { FavStar, NotifyBell } from "./Marks";


/** Una riga partita: orario o stato, squadre una sopra l'altra, punteggio, campanella. */
export function EvRow({ e, fav, selected, onOpen, showDate }: { e: Ev; fav: Set<string>; selected?: boolean; onOpen: (e: Ev) => void; showDate?: boolean }) {
  const live = e.state === "in";
  const team = (t: Ev["home"], o: Ev["home"]) => {
    const lost = e.state === "post" && (o.winner || (!t.winner && Number(t.score) < Number(o.score)));
    return (
      <span className={`flex items-center gap-2 ${lost ? "text-muted" : ""}`}>
        <Crest src={t.logo} name={t.name} size={20} />
        <span className={`min-w-0 flex-1 truncate ${fav.has(t.id) ? "font-bold" : ""}`}>{t.name}</span>
        <span className={`w-8 text-right font-semibold tabular-nums ${live ? "text-critical" : ""}`}>{t.score ?? ""}</span>
      </span>
    );
  };
  const d = new Date(e.date);
  return (
    <li className={`flex items-center gap-1 ${selected ? "bg-primary/10" : ""}`}>
      <button onClick={() => onOpen(e)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left hover:bg-hover">
        <span className={`flex w-14 shrink-0 flex-col text-[0.82em] leading-tight tabular-nums ${live ? "font-semibold text-critical" : "text-muted"}`}>
          {showDate && <span>{d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })}</span>}
          {e.state === "post" && !showDate && <span>{d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" })}</span>}
          <span className="flex items-center gap-1">
            {live && <LiveDot />}
            {e.state === "pre" && showDate ? d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }) : e.status}
          </span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {team(e.home, e.away)}
          {team(e.away, e.home)}
        </span>
      </button>
      {e.state !== "post" && <NotifyBell f={{ id: e.id, kind: "match", name: `${e.home.name} – ${e.away.name}`, sport: e.sport, date: e.date }} />}
      <span className="w-1" />
    </li>
  );
}

/** Partite raggruppate per competizione, con intestazione cliccabile e richiudibile. */
export function EvGroups({ events, fav, selected, onOpen, favComps }: { events: Ev[]; fav: Set<string>; selected?: string; onOpen: (e: Ev) => void; favComps: Set<string> }) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const groups = new Map<string, { comp: Comp; list: Ev[] }>();
  for (const e of events) {
    const g = groups.get(e.comp.id) ?? { comp: e.comp, list: [] };
    g.list.push(e);
    groups.set(e.comp.id, g);
  }
  const order = [...groups.values()].sort(
    (a, b) =>
      Number(favComps.has(b.comp.id)) - Number(favComps.has(a.comp.id)) ||
      Number(b.list.some((e) => fav.has(e.home.id) || fav.has(e.away.id))) - Number(a.list.some((e) => fav.has(e.home.id) || fav.has(e.away.id))) ||
      (b.comp.priority ?? 0) - (a.comp.priority ?? 0) ||
      (a.comp.country ?? "").localeCompare(b.comp.country ?? "", "it") ||
      a.comp.name.localeCompare(b.comp.name, "it"),
  );
  return (
    <div className="flex flex-col">
      {order.map(({ comp, list }) => {
        const open = !closed.has(comp.id);
        const live = list.filter((e) => e.state === "in").length;
        return (
          <section key={comp.id} className="border-t border-line first:border-0">
            <div className="flex items-center gap-2 px-3 py-2">
              <Crest src={comp.logo} name={comp.name} size={24} />
              <Link href={compHref(comp.id)} className="min-w-0 flex-1 hover:underline">
                <span className="block truncate text-[0.92em] font-semibold">{comp.name}</span>
                {comp.country && (
                  <span className="block truncate text-[0.78em] text-muted">
                    {flagEmoji(comp.flag)} {comp.country}
                  </span>
                )}
              </Link>
              {live > 0 && <span className="rounded-full bg-critical px-2 text-[0.75em] font-bold text-primary-fg">{live} live</span>}
              <span className="rounded-full bg-hover px-2 text-[0.78em] font-semibold tabular-nums">{list.length}</span>
              <FavStar f={{ id: comp.id, kind: "comp", name: comp.name, logo: comp.logo, sport: comp.sport }} size={16} />
              <button
                className="btn-icon"
                aria-label={open ? `Chiudi ${comp.name}` : `Apri ${comp.name}`}
                aria-expanded={open}
                onClick={() => setClosed((c) => { const n = new Set(c); if (n.has(comp.id)) n.delete(comp.id); else n.add(comp.id); return n; })}
              >
                <ChevronDown size={16} className={open ? "rotate-180 transition" : "transition"} />
              </button>
            </div>
            {open && (
              <ul className="flex flex-col pb-1">
                {list.sort((a, b) => a.date.localeCompare(b.date)).map((e) => (
                  <EvRow key={e.id} e={e} fav={fav} selected={selected === e.id} onOpen={onOpen} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
