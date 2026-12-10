"use client";

import { useEffect, useState } from "react";
import { Flag, Pause, Play, RotateCcw, SkipForward, Timer, X } from "lucide-react";
import { beep, fmtClock, notify, phaseMinutes, PHASE_LABEL, remaining, setTimer, useTimerState, type PomoPhase, type TimerMode, type TimerState } from "@/lib/timer";

const EVENT = "hub:timer";
/** Apre (o chiude) il pannello timer sovrapposto, da qualsiasi punto dell'hub. */
export const toggleTimer = () => window.dispatchEvent(new Event(EVENT));

const MIN = 60_000;
const PRESETS = [1, 3, 5, 10, 15, 20, 30, 45, 60];
const todayKey = () => new Date().toLocaleDateString("en-CA");

function useNow(active: boolean, ms = 250) {
  const [now, setNow] = useState(0); // 0 sul server: l'ora vera arriva nel browser
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- allinea subito l'orologio
    setNow(Date.now());
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}

const running = (s: TimerState) => !!(s.timer.endAt || s.pomo.endAt || s.stop.startAt);

/** Fa scattare timer e pomodoro anche a pannello chiuso (avviso con suono e notifica). */
export function TimerEngine() {
  const s = useTimerState();
  const now = useNow(!!(s.timer.endAt || s.pomo.endAt), 500);
  useEffect(() => {
    if (s.timer.endAt && s.timer.endAt <= now) {
      setTimer((x) => ({ ...x, timer: { ...x.timer, endAt: null, left: 0, ringing: true } }));
      beep(4);
      notify("⏰ Tempo scaduto", s.timer.label || `Timer di ${fmtClock(s.timer.duration)}`);
    }
    if (s.pomo.endAt && s.pomo.endAt <= now) {
      const p = s.pomo;
      const finishedWork = p.phase === "lavoro";
      const doneToday = (p.day === todayKey() ? p.done : 0) + (finishedWork ? 1 : 0);
      const next: PomoPhase = finishedWork ? (p.round % p.every === 0 ? "pausa-lunga" : "pausa") : "lavoro";
      const round = finishedWork ? p.round : p.round + 1;
      const len = phaseMinutes(p, next) * MIN;
      setTimer((x) => ({ ...x, pomo: { ...x.pomo, phase: next, round, done: doneToday, day: todayKey(), left: len, endAt: p.auto ? Date.now() + len : null } }));
      beep(finishedWork ? 3 : 2);
      notify(finishedWork ? "🍅 Pomodoro completato" : "Pausa finita", finishedWork ? `Ora ${PHASE_LABEL[next].toLowerCase()} di ${phaseMinutes(p, next)} minuti` : "Si riparte con la concentrazione");
    }
  }, [now, s]);
  return null;
}

/** Bottone nell'intestazione: mostra il tempo che scorre quando qualcosa è attivo. */
export function TimerButton() {
  const s = useTimerState();
  const active = running(s);
  const now = useNow(active, 1000);
  const r = remaining(s, now);
  const text = s.pomo.endAt ? `🍅 ${fmtClock(r.pomo)}` : s.timer.endAt ? fmtClock(r.timer) : s.stop.startAt ? fmtClock(r.stop) : s.timer.ringing ? "Tempo!" : "";
  return (
    <button
      onClick={toggleTimer}
      className={`flex h-9 items-center justify-center gap-1.5 rounded-full bg-frame-hover text-frame-muted hover:text-frame-fg ${text ? "px-3" : "w-9"} ${s.timer.ringing ? "animate-pulse text-frame-fg ring-2 ring-accent" : ""}`}
      aria-label={text ? `Timer: ${text}` : "Timer e pomodoro"}
      title="Timer e pomodoro"
    >
      <Timer size={18} />
      {text && <span className="text-[0.85em] font-semibold tabular-nums text-frame-fg">{text}</span>}
    </button>
  );
}

export default function TimerOverlay() {
  const [open, setOpen] = useState(false);
  const s = useTimerState();
  const now = useNow(open && running(s), 100);
  const r = remaining(s, now);

  useEffect(() => {
    const t = () => setOpen((o) => !o);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener(EVENT, t);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener(EVENT, t);
      window.removeEventListener("keydown", key);
    };
  }, []);

  // la prima volta che si avvia qualcosa chiediamo il permesso per le notifiche (servono a pagina in secondo piano)
  const askNotify = () => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
  };
  const mode = (m: TimerMode) => setTimer((x) => ({ ...x, mode: m }));

  if (!open) return null;
  return (
    <div role="dialog" aria-label="Timer e pomodoro" className="fixed bottom-4 right-4 z-50 flex max-h-[calc(100vh-5rem)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-background text-foreground shadow-2xl">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <Timer size={17} className="text-accent" />
        <h2 className="flex-1 font-semibold">Timer</h2>
        <button onClick={() => setOpen(false)} aria-label="Chiudi il timer" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-hover">
          <X size={17} />
        </button>
      </div>
      <div className="flex gap-1 border-b border-line p-2" role="tablist">
        {(["timer", "pomodoro", "cronometro"] as TimerMode[]).map((m) => (
          <button key={m} role="tab" aria-selected={s.mode === m} onClick={() => mode(m)} className={`flex-1 rounded-lg px-2 py-1.5 text-[0.9em] ${s.mode === m ? "bg-hover font-semibold" : "text-muted hover:bg-hover"}`}>
            {m === "pomodoro" ? "🍅 Pomodoro" : m === "timer" ? "Conto alla rovescia" : "Cronometro"}
          </button>
        ))}
      </div>
      <div className="overflow-y-auto p-4">
        {s.mode === "timer" && <CountdownPanel s={s} left={r.timer} onStart={askNotify} />}
        {s.mode === "pomodoro" && <PomodoroPanel s={s} left={r.pomo} onStart={askNotify} />}
        {s.mode === "cronometro" && <StopwatchPanel s={s} elapsed={r.stop} />}
      </div>
    </div>
  );
}

function Big({ ms, total, tenths }: { ms: number; total?: number; tenths?: boolean }) {
  const pct = total ? Math.max(0, Math.min(1, ms / total)) : null;
  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <div className="text-[3.2em] font-bold leading-none tabular-nums" aria-live="off">{fmtClock(ms, tenths)}</div>
      {pct !== null && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-hover">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct * 100}%` }} />
        </div>
      )}
    </div>
  );
}

function CountdownPanel({ s, left, onStart }: { s: TimerState; left: number; onStart: () => void }) {
  const t = s.timer;
  const [mins, setMins] = useState(String(Math.round(t.duration / MIN)));
  const set = (ms: number) => setTimer((x) => ({ ...x, timer: { ...x.timer, duration: ms, left: ms, endAt: null, ringing: false } }));
  const start = () => {
    onStart();
    const l = left > 0 ? left : t.duration;
    setTimer((x) => ({ ...x, timer: { ...x.timer, left: l, endAt: Date.now() + l, ringing: false } }));
  };
  const pause = () => setTimer((x) => ({ ...x, timer: { ...x.timer, left, endAt: null } }));
  return (
    <div className="flex flex-col gap-3">
      <Big ms={left} total={t.duration} />
      {t.ringing && <p className="rounded-lg bg-accent/15 p-2 text-center font-semibold">⏰ Tempo scaduto{t.label ? `: ${t.label}` : ""}</p>}
      <div className="flex justify-center gap-2">
        {t.endAt ? <button className="btn btn-primary" onClick={pause}><Pause size={16} /> Pausa</button> : <button className="btn btn-primary" onClick={start}><Play size={16} /> {left > 0 && left < t.duration ? "Riprendi" : "Avvia"}</button>}
        <button className="btn" onClick={() => set(t.duration)}><RotateCcw size={16} /> Azzera</button>
        {t.endAt && <button className="btn" onClick={() => setTimer((x) => ({ ...x, timer: { ...x.timer, endAt: (x.timer.endAt ?? Date.now()) + MIN } }))}>+1 min</button>}
      </div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {PRESETS.map((m) => (
          <button key={m} className={`chip ${t.duration === m * MIN ? "chip-active" : ""}`} onClick={() => (set(m * MIN), setMins(String(m)))} disabled={!!t.endAt}>
            {m < 60 ? `${m} min` : "1 ora"}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <label className="flex items-center gap-2 text-[0.9em]">
          Minuti
          <input className="input w-20" inputMode="decimal" value={mins} disabled={!!t.endAt} onChange={(e) => setMins(e.target.value)} onBlur={() => { const n = Number(mins.replace(",", ".")); if (n > 0 && n <= 24 * 60) set(Math.round(n * MIN)); }} />
        </label>
        <input className="input min-w-0 flex-1" placeholder="Per cosa? (es. pasta)" value={t.label} onChange={(e) => setTimer((x) => ({ ...x, timer: { ...x.timer, label: e.target.value } }))} aria-label="Etichetta del timer" />
      </div>
    </div>
  );
}

function PomodoroPanel({ s, left, onStart }: { s: TimerState; left: number; onStart: () => void }) {
  const p = s.pomo;
  const total = phaseMinutes(p, p.phase) * MIN;
  const doneToday = p.day === todayKey() ? p.done : 0;
  const setP = (patch: Partial<TimerState["pomo"]>) => setTimer((x) => ({ ...x, pomo: { ...x.pomo, ...patch } }));
  const start = () => {
    onStart();
    const l = left > 0 ? left : total;
    setP({ left: l, endAt: Date.now() + l });
  };
  const skip = () => setP({ endAt: Date.now() }); // il motore passa alla fase successiva
  const reset = () => setP({ phase: "lavoro", round: 1, endAt: null, left: p.work * MIN });
  const setLen = (k: "work" | "short" | "long", v: number) => {
    const next = { ...p, [k]: v };
    setP({ [k]: v, ...(!p.endAt ? { left: phaseMinutes(next, p.phase) * MIN } : {}) });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="text-center">
        <span className={`rounded-full px-3 py-1 text-[0.85em] font-semibold ${p.phase === "lavoro" ? "bg-red-500/15 text-red-700 dark:text-red-300" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"}`}>
          {PHASE_LABEL[p.phase]} · giro {((p.round - 1) % p.every) + 1} di {p.every}
        </span>
      </div>
      <Big ms={left} total={total} />
      <div className="flex justify-center gap-2">
        {p.endAt ? <button className="btn btn-primary" onClick={() => setP({ left, endAt: null })}><Pause size={16} /> Pausa</button> : <button className="btn btn-primary" onClick={start}><Play size={16} /> {left < total ? "Riprendi" : "Avvia"}</button>}
        <button className="btn" onClick={skip} title="Passa alla fase successiva"><SkipForward size={16} /> Salta</button>
        <button className="btn" onClick={reset} title="Ricomincia dal primo giro"><RotateCcw size={16} /></button>
      </div>
      <p className="text-center text-[0.9em]">Oggi: {doneToday ? "🍅".repeat(Math.min(doneToday, 12)) : "nessun pomodoro ancora"}{doneToday > 12 ? ` (${doneToday})` : ""}</p>
      <details className="rounded-xl border border-line p-3 text-[0.9em]">
        <summary className="cursor-pointer font-medium">Impostazioni</summary>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Num label="Concentrazione" value={p.work} onChange={(v) => setLen("work", v)} />
          <Num label="Pausa breve" value={p.short} onChange={(v) => setLen("short", v)} />
          <Num label="Pausa lunga" value={p.long} onChange={(v) => setLen("long", v)} />
        </div>
        <label className="mt-2 flex items-center gap-2">
          Pausa lunga ogni
          <select className="input w-20" value={p.every} onChange={(e) => setP({ every: Number(e.target.value) })}>
            {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          pomodori
        </label>
        <label className="mt-2 flex items-center gap-2">
          <input type="checkbox" checked={p.auto} onChange={(e) => setP({ auto: e.target.checked })} />
          Avvia da solo la fase successiva
        </label>
        <p className="mt-2 text-muted">Il metodo del pomodoro: lavori concentrato per un blocco di tempo, poi fai una breve pausa; ogni tot blocchi, una pausa più lunga.</p>
      </details>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[0.85em] text-muted">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {[1, 2, 3, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 90].map((n) => <option key={n} value={n}>{n} min</option>)}
      </select>
    </label>
  );
}

function StopwatchPanel({ s, elapsed }: { s: TimerState; elapsed: number }) {
  const st = s.stop;
  const setS = (patch: Partial<TimerState["stop"]>) => setTimer((x) => ({ ...x, stop: { ...x.stop, ...patch } }));
  return (
    <div className="flex flex-col gap-3">
      <Big ms={elapsed} tenths />
      <div className="flex justify-center gap-2">
        {st.startAt ? (
          <>
            <button className="btn btn-primary" onClick={() => setS({ acc: elapsed, startAt: null })}><Pause size={16} /> Ferma</button>
            <button className="btn" onClick={() => setS({ laps: [elapsed, ...st.laps].slice(0, 30) })}><Flag size={16} /> Giro</button>
          </>
        ) : (
          <>
            <button className="btn btn-primary" onClick={() => setS({ startAt: Date.now() })}><Play size={16} /> {elapsed ? "Riprendi" : "Avvia"}</button>
            <button className="btn" onClick={() => setS({ acc: 0, laps: [] })} disabled={!elapsed}><RotateCcw size={16} /> Azzera</button>
          </>
        )}
      </div>
      {st.laps.length > 0 && (
        <ol className="flex flex-col text-[0.92em] tabular-nums">
          {st.laps.map((l, i) => (
            <li key={i} className="flex justify-between border-b border-line py-1">
              <span className="text-muted">Giro {st.laps.length - i}</span>
              <span>+{fmtClock(l - (st.laps[i + 1] ?? 0), true)}</span>
              <span className="font-semibold">{fmtClock(l, true)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
