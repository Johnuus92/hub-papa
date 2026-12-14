"use client";

import { teamPage } from "./index";
import type { Ev } from "./model";

/** Ultimo risultato e prossima partita di una squadra (riquadro della home e riassunto del giorno). */
export interface TeamSummary {
  id: string;
  last?: Ev;
  next?: Ev;
}

export const TEAM_TTL = 10 * 60 * 1000;
const KEY = "hub:squadre-home";

type Store = Record<string, { at: number; row: TeamSummary }>;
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
  if (hit && Date.now() - hit.at < TEAM_TTL) return Promise.resolve(hit.row);
  const run = pending.get(id);
  if (run) return run;
  const p = teamPage(id)
    .then((t) => {
      const row: TeamSummary = { id, last: t.last[0], next: t.next[0] };
      try {
        const all = read();
        all[id] = { at: Date.now(), row };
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
