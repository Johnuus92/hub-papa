import type { HubState } from "./types";
import { todayIso } from "./budget";

/**
 * Cosa usa di più la persona: un peso per sezione (/mercati, /giochi…), +1 a ogni visita,
 * che cala ogni giorno (×0,9) così conta l'abitudine recente. Serve al riassunto di Oggi
 * per parlare delle cose che le interessano davvero.
 */
export interface Usage {
  day: string;
  s: Record<string, number>;
}

const DECAY = 0.9;

export function bumpUsage(u: Usage | undefined, section: string): Usage {
  const day = todayIso();
  let s = { ...(u?.s ?? {}) };
  if (u && u.day !== day) {
    const days = Math.max(1, Math.round((Date.parse(day) - Date.parse(u.day)) / 86400000));
    const f = DECAY ** days;
    s = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v * f]).filter(([, v]) => (v as number) > 0.2));
  }
  s[section] = (s[section] ?? 0) + 1;
  return { day, s };
}

/** Quanto conta una sezione (somma delle sezioni indicate). */
export function usageOf(state: Pick<HubState, "usage">, ...sections: string[]) {
  return sections.reduce((a, k) => a + (state.usage?.s[k] ?? 0), 0);
}

/** Le sezioni più usate, in ordine. */
export function topSections(state: Pick<HubState, "usage">, n = 5) {
  return Object.entries(state.usage?.s ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}
