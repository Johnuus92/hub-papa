"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { GameId, GameResult, HubState } from "@/lib/types";
import { addDaysIso, gameDay } from "./daily";

export const nowMs = () => Date.now();

/** Nome mostrato in classifica: quello scelto nelle impostazioni, altrimenti quello dell'account Google. */
export function displayName(state: HubState, meta?: Record<string, unknown>) {
  return state.settings.userName || (meta?.full_name as string) || (meta?.name as string) || "Giocatore";
}

/** Invia il punteggio alla classifica condivisa (solo con l'accesso attivo e se l'utente partecipa). */
export async function pushScore(state: HubState, uid: string | undefined, meta: Record<string, unknown> | undefined, r: GameResult) {
  if (!supabase || !uid || !state.games.shareScores) return;
  await supabase.from("game_scores").upsert({
    user_id: uid,
    game: r.game,
    day: r.day,
    name: displayName(state, meta),
    points: r.points,
    detail: { solved: r.solved, attempts: r.attempts, seconds: r.seconds },
  });
}

/** Stato di una partita del giorno: salvato nell'hub, così si riprende anche da un altro computer. */
export function useGame<P>(game: GameId, initial: () => P) {
  const { state, update, session } = useHub();
  const [day, setDay] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- giorno locale, solo lato client
    setDay(gameDay());
  }, []);
  const key = `${game}:${day}`;
  const progress = (state.games.progress[key] as P | undefined) ?? null;
  const result = state.games.results[key] ?? null;

  const save = useCallback(
    (p: P) =>
      update((s) => {
        // si tengono solo le partite degli ultimi giorni
        const keep = Object.fromEntries(Object.entries(s.games.progress).filter(([k]) => k.split(":")[1] >= addDaysIso(day, -7)));
        return { ...s, games: { ...s.games, progress: { ...keep, [key]: p } } };
      }),
    [update, key, day],
  );

  const finish = useCallback(
    (r: Omit<GameResult, "game" | "day">) => {
      const full: GameResult = { ...r, game, day };
      update((s) => ({ ...s, games: { ...s.games, results: { ...s.games.results, [key]: full } } }));
      void pushScore(state, session?.user.id, session?.user.user_metadata, full);
    },
    [update, key, game, day, state, session],
  );

  // eslint-disable-next-line react-hooks/exhaustive-deps -- initial è una costante del gioco
  const current = useMemo(() => progress ?? (day ? initial() : null), [progress, day]);
  return { day, ready: !!day, progress: current, save, result, finish };
}

export function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Cronometro che parte da `startedAt` (ms) e si ferma quando `stopped`. */
export function useElapsed(startedAt: number | null, stopped: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (stopped || !startedAt) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- orologio
    setNow(nowMs());
    const t = setInterval(() => setNow(nowMs()), 1000);
    return () => clearInterval(t);
  }, [startedAt, stopped]);
  return startedAt && now ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
}
