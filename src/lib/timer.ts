"use client";

import { useSyncExternalStore } from "react";
import { pushMoment } from "./moments";

/** Timer, pomodoro e cronometro: un solo stato per tutto l'hub, salvato nel browser (sopravvive al cambio pagina e al ricaricamento). */
export type TimerMode = "timer" | "pomodoro" | "cronometro";
export type PomoPhase = "lavoro" | "pausa" | "pausa-lunga";

export interface TimerState {
  mode: TimerMode;
  timer: { duration: number; endAt: number | null; left: number; label: string; ringing: boolean };
  pomo: {
    work: number; short: number; long: number; every: number; auto: boolean; phase: PomoPhase; round: number; endAt: number | null; left: number; day: string; done: number;
    taskId?: string | null; // attività su cui ci si sta concentrando
    taskTitle?: string;
    cut?: number | null; // fase saltata prima della fine: minuti davvero fatti
    release?: boolean; // a fine fase si scollega l'attività (segnata fatta durante il pomodoro)
  };
  stop: { startAt: number | null; acc: number; laps: number[] };
}

const KEY = "hub:timer";
const MIN = 60_000;
export const DEFAULT_TIMER: TimerState = {
  mode: "timer",
  timer: { duration: 10 * MIN, endAt: null, left: 10 * MIN, label: "", ringing: false },
  pomo: { work: 25, short: 5, long: 15, every: 4, auto: true, phase: "lavoro", round: 1, endAt: null, left: 25 * MIN, day: "", done: 0 },
  stop: { startAt: null, acc: 0, laps: [] },
};

let state: TimerState = DEFAULT_TIMER;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<TimerState> | null;
    if (s) state = { ...DEFAULT_TIMER, ...s, timer: { ...DEFAULT_TIMER.timer, ...s.timer }, pomo: { ...DEFAULT_TIMER.pomo, ...s.pomo }, stop: { ...DEFAULT_TIMER.stop, ...s.stop } };
  } catch {
    /* stato non leggibile: si riparte da zero */
  }
}

export function getTimer(): TimerState {
  load();
  return state;
}
export function setTimer(f: (s: TimerState) => TimerState) {
  load();
  state = f(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* spazio pieno: pazienza */
  }
  subs.forEach((x) => x());
}
function subscribe(cb: () => void) {
  subs.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    loaded = false;
    load();
    cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    subs.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}
export function useTimerState(): TimerState {
  return useSyncExternalStore(subscribe, getTimer, () => DEFAULT_TIMER);
}

export const phaseMinutes = (p: TimerState["pomo"], phase: PomoPhase) => (phase === "lavoro" ? p.work : phase === "pausa" ? p.short : p.long);
export const PHASE_LABEL: Record<PomoPhase, string> = { lavoro: "Concentrazione", pausa: "Pausa breve", "pausa-lunga": "Pausa lunga" };

/** Tempo rimasto (o trascorso, per il cronometro) in millisecondi. */
export function remaining(s: TimerState, now: number) {
  return {
    timer: s.timer.endAt ? Math.max(0, s.timer.endAt - now) : s.timer.left,
    pomo: s.pomo.endAt ? Math.max(0, s.pomo.endAt - now) : s.pomo.left,
    stop: s.stop.acc + (s.stop.startAt ? now - s.stop.startAt : 0),
  };
}

export function fmtClock(ms: number, tenths = false) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const base = `${h ? `${h}:${String(m).padStart(2, "0")}` : String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return tenths ? `${base},${Math.floor((ms % 1000) / 100)}` : base;
}

/** Suono di avviso generato dal browser (niente file audio). */
export function beep(times = 3) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = i % 2 ? 660 : 880;
      const t = ctx.currentTime + i * 0.45;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.4);
    }
    setTimeout(() => ctx.close(), times * 450 + 300);
  } catch {
    /* audio non disponibile */
  }
}

export function notify(title: string, body: string) {
  pushMoment({ kind: "timer", title: title.replace(/^\p{Extended_Pictographic}\s*/u, ""), body });
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(title, { body, icon: "/logo.png", tag: "hub-timer" });
    } catch {
      /* alcuni browser vogliono il service worker: basta il suono */
    }
  }
}
