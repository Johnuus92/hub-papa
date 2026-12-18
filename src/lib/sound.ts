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

function tone(c: AudioContext, f: number, at: number, len: number, vol: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
  g.gain.setValueAtTime(vol, at + len - 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + len + 0.02);
}

/** Suona a ripetizione finché non si chiama la funzione restituita. */
function loop(play: (c: AudioContext, t: number) => void, every: number): () => void {
  const run = () => {
    const c = audio();
    if (c && c.state === "running") play(c, c.currentTime + 0.02);
  };
  run();
  const id = window.setInterval(run, every);
  return () => clearInterval(id);
}

/** Suoneria di una chiamata in arrivo: tre note che salgono, ripetute. */
export const ringtone = () =>
  loop((c, t) => {
    [659.3, 830.6, 987.8, 659.3, 830.6, 987.8].forEach((f, i) => tone(c, f, t + i * 0.16 + (i > 2 ? 0.25 : 0), 0.15, 0.22));
  }, 2600);

/** Segnale di libero per chi chiama. */
export const ringback = () => loop((c, t) => tone(c, 425, t, 1, 0.08), 4000);

/** Due note che scendono: chiamata finita. */
export function hangupTone() {
  const c = audio();
  if (!c || c.state !== "running") return;
  const t = c.currentTime + 0.02;
  tone(c, 660, t, 0.18, 0.15);
  tone(c, 440, t + 0.2, 0.28, 0.15);
}
