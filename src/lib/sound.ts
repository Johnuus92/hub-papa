"use client";

/**
 * Suoni brevi generati dal browser (niente file audio).
 * I browser fanno suonare una pagina solo dopo un primo tocco o clic: il contesto audio
 * si prepara al primo gesto e poi resta pronto per gli avvisi che arrivano da soli.
 */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx ??= new Ctx();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

if (typeof window !== "undefined") {
  const unlock = () => {
    audio();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

/** «Ding-dong» leggero per un messaggio in chat. */
export function chime() {
  const c = audio();
  if (!c || c.state !== "running") return;
  const notes: [number, number][] = [[987.8, 0], [1318.5, 0.13]]; // si5 → mi6
  for (const [f, delay] of notes) {
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const o2 = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o2.type = "triangle";
    o.frequency.value = f;
    o2.frequency.value = f * 2;
    const g2 = c.createGain();
    g2.gain.value = 0.15;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(g);
    o2.connect(g2).connect(g);
    g.connect(c.destination);
    o.start(t);
    o2.start(t);
    o.stop(t + 0.6);
    o2.stop(t + 0.6);
  }
}
