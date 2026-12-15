"use client";

import { espnFresh, teamPage } from "./index";
import type { Ev } from "./model";

/** Ultimo risultato e prossima partita di una squadra (riquadro della home e riassunto del giorno). */
export interface TeamSummary {
  id: string;
  last?: Ev;
  next?: Ev;
}

export const TEAM_TTL = 10 * 60 * 1000;
const LIVE_TTL = 20 * 1000; // con una partita in corso o vicina: ogni 20 secondi
const KEY = "hub:squadre-home-2"; // v2: partite vicine rilette dal tabellone

type Store = Record<string, { at: number; ttl?: number; row: TeamSummary }>;
const read = (): Store => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Store;
  } catch {
    return {};
  }
};

const pending = new Map<string, Promise<TeamSummary>>();

/** Con memoria di 10 minuti (condivisa tra le pagine aperte nella stessa scheda). */
export function loadTeamSummary(id: string): Promise<TeamSummary> {
  const hit = read()[id];
  if (hit && Date.now() - hit.at < (hit.ttl ?? TEAM_TTL)) return Promise.resolve(hit.row);
  const run = pending.get(id);
  if (run) return run;
  const p = teamPage(id)
    .then(async (t) => {
      const now = Date.now();
      // il calendario della squadra può restare indietro: le partite da ieri a domani si rileggono dal tabellone
      const near = (e: Ev) => Math.abs(new Date(e.date).getTime() - now) < 2 * 86400000;
      const list = [...t.last.slice(0, 2), ...t.next.slice(0, 2)];
      const fresh = await Promise.all(list.map((e) => (e.id.startsWith("e:") && near(e) ? espnFresh(e).catch(() => e) : e)));
      // una partita «in programma» iniziata da più di 5 ore senza dati è quasi certamente finita
      const fixed = fresh.map((e) => (e.state === "pre" && now - new Date(e.date).getTime() > 5 * 3600000 ? { ...e, state: "post" as const, status: "Finale" } : e));
      const done = fixed.filter((e) => e.state === "post").sort((a, b) => b.date.localeCompare(a.date));
      const open = fixed.filter((e) => e.state !== "post").sort((a, b) => (a.state === "in" ? -1 : b.state === "in" ? 1 : a.date.localeCompare(b.date)));
      const row: TeamSummary = { id, last: done[0], next: open[0] };
      const hot = open[0] && (open[0].state === "in" || new Date(open[0].date).getTime() - now < 3 * 3600000);
      try {
        const all = read();
        all[id] = { at: Date.now(), ttl: hot ? LIVE_TTL : TEAM_TTL, row };
        sessionStorage.setItem(KEY, JSON.stringify(all));
      } catch {
        /* spazio pieno: pazienza */
      }
      return row;
    })
    .finally(() => pending.delete(id));
  pending.set(id, p);
  return p;
}
