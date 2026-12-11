"use client";

import { useCallback, useState } from "react";
import { useHub } from "@/lib/store";
import type { SportFixture, SportTeam } from "@/lib/types";

export async function json<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const d = await r.json();
  if (!r.ok) throw new Error((d as { error?: string }).error ?? "Dati non disponibili");
  return d as T;
}

export const teamsOf = (league: string) => json<{ id: string; name: string; logo?: string }[]>(`/api/sport?op=teams&league=${encodeURIComponent(league)}`);

/** Scarica calendario e risultati di tutte le squadre preferite (e della F1) e li salva nell'hub. */
export async function fetchFixtures(teams: SportTeam[], f1: boolean): Promise<{ list: SportFixture[]; errors: string[] }> {
  const errors: string[] = [];
  const parts = await Promise.all([
    ...teams.map((t) =>
      json<SportFixture[]>(`/api/sport?op=schedule&sport=${t.sport}&league=${encodeURIComponent(t.league)}&team=${t.id}`).catch((e: Error) => {
        errors.push(`${t.name}: ${e.message}`);
        return [] as SportFixture[];
      }),
    ),
    f1
      ? json<SportFixture[]>("/api/sport?op=f1").catch((e: Error) => {
          errors.push(`Formula 1: ${e.message}`);
          return [] as SportFixture[];
        })
      : Promise.resolve([] as SportFixture[]),
  ]);
  const byId = new Map<string, SportFixture>();
  for (const f of parts.flat()) byId.set(f.id, f);
  return { list: [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)), errors };
}

export function useSportRefresh() {
  const { state, update } = useHub();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const refresh = useCallback(async () => {
    setBusy(true);
    const { list, errors: errs } = await fetchFixtures(state.sport.teams, state.sport.f1);
    setErrors(errs);
    // se una fonte non risponde, si tengono le partite già note di quella squadra
    update((s) => {
      const failed = new Set(s.sport.teams.filter((t) => !list.some((f) => f.team === t.key)).map((t) => t.key));
      if (s.sport.f1 && !list.some((f) => f.team === "f1")) failed.add("f1");
      const kept = s.sport.fixtures.filter((f) => failed.has(f.team));
      return { ...s, sport: { ...s.sport, fixtures: [...list, ...kept].sort((a, b) => a.date.localeCompare(b.date)), fetchedAt: Date.now() } };
    });
    setBusy(false);
  }, [state.sport.teams, state.sport.f1, update]);
  return { refresh, busy, errors };
}
