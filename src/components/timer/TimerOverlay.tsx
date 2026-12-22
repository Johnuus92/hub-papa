"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/lib/store";
import type { Task } from "@/lib/types";
import { Check, Flag, Music, Pause, Play, RotateCcw, SkipForward, Timer, X } from "lucide-react";
import { usePlayer } from "@/lib/player";
import { controls, lastPlayed, useSpotify, type LastPlayed } from "@/lib/spotify";
import { completeTask } from "@/lib/work";
import { fmtMin } from "@/lib/effort";
import { beep, fmtClock, getTimer, notify, phaseMinutes, PHASE_LABEL, remaining, setTimer, useTimerState, type PomoPhase, type TimerMode, type TimerState } from "@/lib/timer";

const EVENT = "hub:timer";
const OPEN = "hub:timer-open";
/** Apre (o chiude) il pannello timer sovrapposto, da qualsiasi punto dell'hub. */
export const toggleTimer = () => window.dispatchEvent(new Event(EVENT));

/** Pomodoro su un'attività: parte subito una fase di concentrazione e il tempo resta segnato sull'attività. */
export function focusOn(task: Pick<Task, "id" | "title">) {
  if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
  setTimer((x) => {
    const len = x.pomo.work * MIN;
    return { ...x, mode: "pomodoro", pomo: { ...x.pomo, phase: "lavoro", taskId: task.id, taskTitle: task.title, cut: null, left: len, endAt: Date.now() + len } };
  });
  window.dispatchEvent(new Event(OPEN));
}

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

/** Avvia o mette in pausa ciò che si vede nella scheda attiva (anche con la barra spaziatrice). */
function toggleRun(s: TimerState, r: { timer: number; pomo: number; stop: number }, onStart: () => void) {
  if (s.mode === "timer") {
    if (s.timer.endAt) return setTimer((x) => ({ ...x, timer: { ...x.timer, left: r.timer, endAt: null } }));
    onStart();
    const l = r.timer > 0 ? r.timer : s.timer.duration;
    return setTimer((x) => ({ ...x, timer: { ...x.timer, left: l, endAt: Date.now() + l, ringing: false } }));
  }
  if (s.mode === "pomodoro") {
    if (s.pomo.endAt) return setTimer((x) => ({ ...x, pomo: { ...x.pomo, left: r.pomo, endAt: null } }));
    onStart();
    const total = phaseMinutes(s.pomo, s.pomo.phase) * MIN;
    const l = r.pomo > 0 ? r.pomo : total;
    return setTimer((x) => ({ ...x, pomo: { ...x.pomo, left: l, endAt: Date.now() + l } }));
  }
  if (s.stop.startAt) return setTimer((x) => ({ ...x, stop: { ...x.stop, acc: r.stop, startAt: null } }));
  return setTimer((x) => ({ ...x, stop: { ...x.stop, startAt: Date.now() } }));
}

/** Colore di ogni fase: rosso corallo per la concentrazione, verde per la pausa, azzurro per la pausa lunga. */
const TONE: Record<string, string> = { lavoro: "#f2655c", pausa: "#3fcf8e", "pausa-lunga": "#5aa9f5", timer: "#f5a524", cronometro: "#a78bfa" };

/** Fa scattare timer e pomodoro anche a pannello chiuso (avviso con suono e notifica). */
export function TimerEngine() {
  const s = useTimerState();
  const { update } = useHub();
  const now = useNow(!!(s.timer.endAt || s.pomo.endAt), 500);
  // «Concentrati ora» su un'attività ancora da fare: passa in corso
  const focusId = s.pomo.taskId;
  useEffect(() => {
    if (!focusId) return;
    update((st) =>
      st.work.tasks.some((t) => t.id === focusId && t.status === "da-fare")
        ? { ...st, work: { ...st.work, tasks: st.work.tasks.map((t) => (t.id === focusId ? { ...t, status: "in-corso" as const } : t)) } }
        : st,
    );
  }, [focusId, update]);
  useEffect(() => {
    if (s.timer.endAt && s.timer.endAt <= now) {
      setTimer((x) => ({ ...x, timer: { ...x.timer, endAt: null, left: 0, ringing: true } }));
      beep(4);
      notify("⏰ Tempo scaduto", s.timer.label || `Timer di ${fmtClock(s.timer.duration)}`);
    }
    if (s.pomo.endAt && s.pomo.endAt <= now) {
      const p = s.pomo;
      const finishedWork = p.phase === "lavoro";
      if (finishedWork) {
        // sessione di concentrazione: va nell'andamento e, se c'è, sull'attività
        const min = Math.round(p.cut ?? p.work);
        if (min >= 1)
          update((st) => ({
            ...st,
            focus: { log: [...(st.focus?.log ?? []), { at: Date.now(), min, ...(p.taskId ? { taskId: p.taskId } : {}) }].slice(-3000) },
            work: p.taskId ? { ...st.work, tasks: st.work.tasks.map((t) => (t.id === p.taskId ? { ...t, focusMin: (t.focusMin ?? 0) + min } : t)) } : st.work,
          }));
      }
      const doneToday = (p.day === todayKey() ? p.done : 0) + (finishedWork ? 1 : 0);
      const next: PomoPhase = finishedWork ? (p.round % p.every === 0 ? "pausa-lunga" : "pausa") : "lavoro";
      const round = finishedWork ? p.round : p.round + 1;
      const len = phaseMinutes(p, next) * MIN;
      setTimer((x) => ({
        ...x,
        pomo: { ...x.pomo, phase: next, round, done: doneToday, day: todayKey(), left: len, cut: null, endAt: p.auto ? Date.now() + len : null, ...(p.release ? { taskId: null, taskTitle: "", release: false } : {}) },
      }));
      beep(finishedWork ? 3 : 2);
      notify(finishedWork ? "🍅 Pomodoro completato" : "Pausa finita", finishedWork ? `Ora ${PHASE_LABEL[next].toLowerCase()} di ${phaseMinutes(p, next)} minuti` : "Si riparte con la concentrazione");
    }
  }, [now, s, update]);
  return null;
}

/** Bottone nell'intestazione: mostra il tempo che scorre quando qualcosa è attivo. */
export function TimerButton() {
  const s = useTimerState();
  const active = running(s);
  const now = useNow(active, 1000);
  const r = remaining(s, now);
  const text = s.pomo.endAt ? fmtClock(r.pomo) : s.timer.endAt ? fmtClock(r.timer) : s.stop.startAt ? fmtClock(r.stop) : s.timer.ringing ? "Tempo!" : "";
  // il colore di ciò che sta andando: pomodoro (lavoro/pausa), timer o cronometro
  const tone = s.pomo.endAt ? TONE[s.pomo.phase] : s.timer.endAt || s.timer.ringing ? TONE.timer : s.stop.startAt ? TONE.cronometro : undefined;
  return (
    <button
      style={tone ? { ["--tone" as string]: tone } : undefined}
      data-live={tone ? (s.pomo.endAt || s.timer.endAt || s.stop.startAt ? "corre" : "fermo") : undefined}
      onClick={toggleTimer}
      className={`timer-chip flex h-9 items-center justify-center gap-1.5 rounded-full bg-frame-hover text-frame-muted hover:text-frame-fg ${text ? "px-3" : "w-9"} ${s.timer.ringing ? "animate-pulse text-frame-fg ring-2 ring-accent" : ""}`}
      aria-label={text ? `Timer: ${text}` : "Timer e pomodoro"}
      title="Timer e pomodoro"
    >
      <Timer size={18} />
      {text && <span key={tone} className="timer-chip-text text-[0.85em] font-semibold tabular-nums">{text}</span>}
    </button>
  );
}

export default function TimerOverlay() {
  const [open, setOpen] = useState(false);
  const s = useTimerState();
  const now = useNow(open && running(s), 100);
  const r = remaining(s, now);

  // il lettore musicale si sposta di lato quando il pannello è aperto, invece di finirci sotto
  useEffect(() => {
    document.documentElement.toggleAttribute("data-timer-open", open);
    return () => document.documentElement.removeAttribute("data-timer-open");
  }, [open]);

  const askNotifyRef = () => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
  };
  useEffect(() => {
    if (!open) return;
    const space = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.code !== "Space" || e.repeat || el?.closest("input, textarea, select, button, [contenteditable=true]")) return;
      e.preventDefault();
      const cur = getTimer();
      toggleRun(cur, remaining(cur, Date.now()), askNotifyRef);
    };
    window.addEventListener("keydown", space);
    return () => window.removeEventListener("keydown", space);
  }, [open]);

  useEffect(() => {
    const t = () => setOpen((o) => !o);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const o = () => setOpen(true);
    window.addEventListener(OPEN, o);
    window.addEventListener(EVENT, t);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener(OPEN, o);
      window.removeEventListener(EVENT, t);
      window.removeEventListener("keydown", key);
    };
  }, []);

  // la prima volta che si avvia qualcosa chiediamo il permesso per le notifiche (servono a pagina in secondo piano)
  const askNotify = askNotifyRef;
  const mode = (m: TimerMode) => setTimer((x) => ({ ...x, mode: m }));

  if (!open) return null;
  const tone = s.mode === "pomodoro" ? TONE[s.pomo.phase] : TONE[s.mode];
  const live = s.mode === "timer" ? !!s.timer.endAt : s.mode === "pomodoro" ? !!s.pomo.endAt : !!s.stop.startAt;
  return (
    <div
      role="dialog"
      aria-label="Timer e pomodoro"
      data-theme="scuro"
      className="timer-panel fixed bottom-4 right-4 z-50 flex max-h-[calc(100vh-5rem)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-white/10 text-foreground shadow-2xl"
      style={{ ["--tone" as string]: tone }}
    >
      <div className={`timer-glow ${live ? "timer-glow-live" : ""}`} aria-hidden />
      <div className="relative flex items-center gap-1 px-3 pt-3" role="tablist">
        {(["timer", "pomodoro", "cronometro"] as TimerMode[]).map((m) => (
          <button key={m} role="tab" aria-selected={s.mode === m} onClick={() => mode(m)} className={`flex-1 rounded-full px-2 py-1.5 text-[0.85em] transition ${s.mode === m ? "bg-white/10 font-semibold text-white" : "text-white/55 hover:bg-white/5 hover:text-white/80"}`}>
            {m === "pomodoro" ? "Pomodoro" : m === "timer" ? "Timer" : "Cronometro"}
          </button>
        ))}
        <button onClick={() => setOpen(false)} aria-label="Chiudi il timer" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white">
          <X size={16} />
        </button>
      </div>
      <div className="relative overflow-y-auto px-4 pb-4 pt-2">
        {s.mode === "timer" && <CountdownPanel s={s} left={r.timer} onToggle={() => toggleRun(s, r, askNotify)} />}
        {s.mode === "pomodoro" && <PomodoroPanel s={s} left={r.pomo} onToggle={() => toggleRun(s, r, askNotify)} />}
        {s.mode === "cronometro" && <StopwatchPanel s={s} elapsed={r.stop} onToggle={() => toggleRun(s, r, askNotify)} />}
      </div>
    </div>
  );
}

/**
 * Quadrante: 60 tacche intorno, arco che si riempie col tempo trascorso e pallino in testa.
 * fill = parte già fatta (0–1). Colore dalla variabile --tone del pannello.
 */
function Dial({ ms, fill, label, tenths, live, onToggle }: { ms: number; fill: number; label: string; tenths?: boolean; live: boolean; onToggle: () => void }) {
  const R = 86;
  const C = 2 * Math.PI * R;
  const f = Math.max(0, Math.min(1, fill));
  const a = f * 2 * Math.PI - Math.PI / 2;
  const head = { x: 120 + R * Math.cos(a), y: 120 + R * Math.sin(a) };
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <button onClick={onToggle} className="group relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/40" aria-label={live ? "Metti in pausa" : "Avvia"}>
        <svg viewBox="0 0 240 240" className="h-60 w-60" aria-hidden>
          {Array.from({ length: 60 }, (_, i) => {
            const t = (i / 60) * 2 * Math.PI - Math.PI / 2;
            const major = i % 5 === 0;
            const r1 = major ? 104 : 107;
            const done = i / 60 <= f && f > 0;
            return (
              <line
                key={i}
                x1={120 + r1 * Math.cos(t)}
                y1={120 + r1 * Math.sin(t)}
                x2={120 + 113 * Math.cos(t)}
                y2={120 + 113 * Math.sin(t)}
                stroke={done ? "var(--tone)" : "rgba(255,255,255,0.22)"}
                strokeOpacity={done ? (major ? 1 : 0.75) : major ? 1 : 0.55}
                strokeWidth={major ? 2 : 1.2}
                strokeLinecap="round"
                style={{ transition: "stroke 400ms ease" }}
              />
            );
          })}
          <circle cx="120" cy="120" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
          {f > 0 && (
            <circle
              cx="120"
              cy="120"
              r={R}
              fill="none"
              stroke="var(--tone)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${C * f} ${C}`}
              transform="rotate(-90 120 120)"
              style={{ transition: "stroke-dasharray 300ms linear, stroke 400ms ease", filter: "drop-shadow(0 0 6px color-mix(in srgb, var(--tone) 60%, transparent))" }}
            />
          )}
          {f > 0 && <circle cx={head.x} cy={head.y} r="5.5" fill="#fff" style={{ transition: "cx 300ms linear, cy 300ms linear" }} />}
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[3.4em] font-extralight leading-none tracking-tight text-white tabular-nums">{fmtClock(ms, tenths)}</span>
          <span className="mt-2 text-[0.72em] font-semibold uppercase tracking-[0.22em]" style={{ color: "var(--tone)" }}>{label}</span>
        </span>
      </button>
    </div>
  );
}

/** Pillole sotto il quadrante, come «+5 min» e «Spazio per pausa». */
function Pills({ live, onToggle, extra }: { live: boolean; onToggle: () => void; extra?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {extra}
      <button onClick={onToggle} className="flex items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-1.5 text-[0.85em] font-medium text-white/75 transition hover:bg-white/14 hover:text-white">
        {live ? <Pause size={14} /> : <Play size={14} />}
        <span>
          <kbd className="font-sans">Spazio</kbd> per {live ? "pausa" : "avviare"}
        </span>
      </button>
    </div>
  );
}
const tonePill = "rounded-full px-3.5 py-1.5 text-[0.85em] font-semibold transition hover:brightness-125";
const toneStyle = { background: "color-mix(in srgb, var(--tone) 18%, transparent)", color: "var(--tone)" };

function CountdownPanel({ s, left, onToggle }: { s: TimerState; left: number; onToggle: () => void }) {
  const t = s.timer;
  const [mins, setMins] = useState(String(Math.round(t.duration / MIN)));
  const set = (ms: number) => setTimer((x) => ({ ...x, timer: { ...x.timer, duration: ms, left: ms, endAt: null, ringing: false } }));
  return (
    <div className="flex flex-col gap-3">
      <Dial ms={left} fill={t.duration ? 1 - left / t.duration : 0} label={t.ringing ? "Tempo!" : t.label || "Timer"} live={!!t.endAt} onToggle={onToggle} />
      {t.ringing && <p className="rounded-xl p-2 text-center font-semibold" style={toneStyle}>Tempo scaduto{t.label ? `: ${t.label}` : ""}</p>}
      <Pills
        live={!!t.endAt}
        onToggle={onToggle}
        extra={
          <>
            {t.endAt && <button className={tonePill} style={toneStyle} onClick={() => setTimer((x) => ({ ...x, timer: { ...x.timer, endAt: (x.timer.endAt ?? Date.now()) + MIN } }))}>+1 min</button>}
            <button className="flex h-8 w-8 items-center justify-center rounded-full bg-white/8 text-white/70 hover:bg-white/14 hover:text-white" onClick={() => set(t.duration)} aria-label="Azzera" title="Azzera"><RotateCcw size={14} /></button>
          </>
        }
      />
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

function PomodoroPanel({ s, left, onToggle }: { s: TimerState; left: number; onToggle: () => void }) {
  const p = s.pomo;
  const total = phaseMinutes(p, p.phase) * MIN;
  const doneToday = p.day === todayKey() ? p.done : 0;
  const setP = (patch: Partial<TimerState["pomo"]>) => setTimer((x) => ({ ...x, pomo: { ...x.pomo, ...patch } }));
  // il motore passa alla fase successiva; se era concentrazione conta solo il tempo davvero fatto
  const skip = () => setP({ endAt: Date.now(), cut: p.phase === "lavoro" ? (total - left) / MIN : null });
  const reset = () => setP({ phase: "lavoro", round: 1, endAt: null, left: p.work * MIN });
  const setLen = (k: "work" | "short" | "long", v: number) => {
    const next = { ...p, [k]: v };
    setP({ [k]: v, ...(!p.endAt ? { left: phaseMinutes(next, p.phase) * MIN } : {}) });
  };
  return (
    <div className="flex flex-col gap-3">
      <Dial ms={left} fill={total ? 1 - left / total : 0} label={p.phase === "lavoro" ? "Concentrazione" : PHASE_LABEL[p.phase]} live={!!p.endAt} onToggle={onToggle} />
      <Pills
        live={!!p.endAt}
        onToggle={onToggle}
        extra={
          <>
            <button className={tonePill} style={toneStyle} onClick={() => setP(p.endAt ? { endAt: p.endAt + 5 * MIN } : { left: left + 5 * MIN })} title="Aggiungi 5 minuti a questa fase">+5 min</button>
            <button className="flex h-8 w-8 items-center justify-center rounded-full bg-white/8 text-white/70 hover:bg-white/14 hover:text-white" onClick={skip} aria-label="Passa alla fase successiva" title="Passa alla fase successiva"><SkipForward size={14} /></button>
            <button className="flex h-8 w-8 items-center justify-center rounded-full bg-white/8 text-white/70 hover:bg-white/14 hover:text-white" onClick={reset} aria-label="Ricomincia dal primo giro" title="Ricomincia dal primo giro"><RotateCcw size={14} /></button>
          </>
        }
      />
      <Rounds every={p.every} round={p.round} phase={p.phase} />
      {p.taskId && <FocusTask id={p.taskId} title={p.taskTitle ?? ""} />}
      <MusicResume />
      <p className="text-center text-[0.85em] text-white/55">Oggi: {doneToday ? `${doneToday} ${doneToday === 1 ? "pomodoro" : "pomodori"}` : "nessun pomodoro ancora"}</p>
      <details className="rounded-2xl bg-white/5 p-3 text-[0.9em]">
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

/** Musica per concentrarsi: riprende Spotify da dove eri e apre il lettore dell'hub. */
function MusicResume() {
  const sp = useSpotify();
  const { item, play } = usePlayer();
  const [last, setLast] = useState<LastPlayed | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dato salvato nel browser, solo lato client
    setLast(lastPlayed());
  }, [sp.track?.uri]);
  if (!sp.connected) return null;
  const playing = item?.kind === "spotify" && !sp.paused && sp.track;
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white/5 px-3 py-2 text-[0.9em]">
      <Music size={15} className="shrink-0 text-[#1DB954]" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-white">{playing ? sp.track!.name : "Musica per concentrarti"}</span>
        <span className="block truncate text-[0.85em] text-white/50">{playing ? sp.track!.artists : last ? `Riprendi: ${last.name} · ${last.artists}` : "Riprendi l'ultimo ascolto di Spotify"}</span>
      </span>
      {playing ? (
        <button onClick={() => void controls.current?.toggle()} className="flex h-8 w-8 items-center justify-center rounded-full bg-white/8 text-white/80 hover:bg-white/14 hover:text-white" aria-label="Metti in pausa la musica" title="Pausa"><Pause size={14} /></button>
      ) : (
        <button
          onClick={() => play({ kind: "spotify", type: "resume", spotifyId: String(Date.now()), title: last?.name ?? "Spotify", subtitle: last ? `Riprendi · ${last.artists}` : "Riprendi" })}
          className="flex h-8 items-center gap-1.5 rounded-full bg-[#1DB954] px-3 font-semibold text-black hover:brightness-110"
        >
          <Play size={13} fill="currentColor" /> Riprendi Spotify
        </button>
      )}
    </div>
  );
}

/** Attività collegata al pomodoro: si può segnare fatta o scollegare. */
function FocusTask({ id, title }: { id: string; title: string }) {
  const { state, update } = useHub();
  const task = state.work.tasks.find((t) => t.id === id);
  const unlink = () => setTimer((x) => ({ ...x, pomo: { ...x.pomo, taskId: null, taskTitle: "" } }));
  const done = () => {
    update((st) => ({ ...st, work: { ...st.work, tasks: st.work.tasks.map((t) => (t.id === id ? completeTask(t) : t)) } }));
    // chiusa durante la concentrazione: il pomodoro conta come concluso (minuti fatti sull'attività e nell'andamento)
    const p = getTimer().pomo;
    const total = phaseMinutes(p, "lavoro") * MIN;
    const left = p.endAt ? p.endAt - Date.now() : p.left;
    if (p.phase === "lavoro" && left > 0 && left < total) setTimer((x) => ({ ...x, pomo: { ...x.pomo, endAt: Date.now(), cut: (total - left) / MIN, release: true } }));
    else unlink();
  };
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white/5 px-3 py-2 text-[0.9em]">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--tone)", boxShadow: "0 0 8px var(--tone)" }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-white">{task?.title ?? title}</span>
        <span className="block text-[0.85em] text-white/50">{task?.focusMin ? `${fmtMin(task.focusMin)} di concentrazione finora` : "Il tempo resta segnato su questa attività"}</span>
      </span>
      {task && task.status !== "fatta" && (
        <button onClick={done} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/8 text-white/70 hover:bg-white/14 hover:text-white" aria-label="Segna come fatta" title="Segna come fatta"><Check size={14} /></button>
      )}
      <button onClick={unlink} className="flex h-7 w-7 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-white" aria-label="Scollega l'attività" title="Scollega"><X size={14} /></button>
    </div>
  );
}

/** Pallini dei giri: pieni quelli fatti, quello in corso acceso. */
function Rounds({ every, round, phase }: { every: number; round: number; phase: PomoPhase }) {
  const cur = ((round - 1) % every) + 1;
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`Giro ${cur} di ${every}`}>
      {Array.from({ length: every }, (_, i) => {
        const done = i + 1 < cur || (i + 1 === cur && phase !== "lavoro");
        const now = i + 1 === cur && phase === "lavoro";
        return <span key={i} className={`h-1.5 rounded-full transition-all duration-500 ${now ? "w-5" : "w-1.5"}`} style={{ background: done || now ? "var(--tone)" : "rgba(255,255,255,0.18)" }} />;
      })}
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

function StopwatchPanel({ s, elapsed, onToggle }: { s: TimerState; elapsed: number; onToggle: () => void }) {
  const st = s.stop;
  const setS = (patch: Partial<TimerState["stop"]>) => setTimer((x) => ({ ...x, stop: { ...x.stop, ...patch } }));
  return (
    <div className="flex flex-col gap-3">
      <Dial ms={elapsed} fill={(elapsed % 60_000) / 60_000} label="Cronometro" tenths live={!!st.startAt} onToggle={onToggle} />
      <Pills
        live={!!st.startAt}
        onToggle={onToggle}
        extra={
          st.startAt ? (
            <button className={`${tonePill} flex items-center gap-1.5`} style={toneStyle} onClick={() => setS({ laps: [elapsed, ...st.laps].slice(0, 30) })}><Flag size={14} /> Giro</button>
          ) : (
            <button className="flex h-8 w-8 items-center justify-center rounded-full bg-white/8 text-white/70 hover:bg-white/14 hover:text-white disabled:opacity-40" onClick={() => setS({ acc: 0, laps: [] })} disabled={!elapsed} aria-label="Azzera" title="Azzera"><RotateCcw size={14} /></button>
          )
        }
      />
      {st.laps.length > 0 && (
        <ol className="flex flex-col text-[0.92em] tabular-nums">
          {st.laps.map((l, i) => (
            <li key={i} className="flex justify-between border-b border-white/8 py-1">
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
