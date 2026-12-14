"use client";

/** Volume del lettore, ricordato tra pagine e ricaricamenti. Si parte da metà. */
const KEY = "hub:volume";

export function savedVolume(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return localStorage.getItem(KEY) != null && v >= 0 && v <= 1 ? v : 0.5;
  } catch {
    return 0.5;
  }
}

/** Da usare come ref di un <audio>: imposta il volume salvato e salva ogni cambio fatto dall'utente. */
export function bindVolume(el: HTMLAudioElement | null) {
  if (!el || el.dataset.vol) return;
  el.dataset.vol = "1";
  el.volume = savedVolume();
  el.addEventListener("volumechange", () => {
    try {
      localStorage.setItem(KEY, String(el.muted ? savedVolume() : el.volume));
    } catch {
      /* niente */
    }
  });
}
