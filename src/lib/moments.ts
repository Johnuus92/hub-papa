"use client";

/**
 * «Momenti»: avvisi brevi che fanno allargare per qualche secondo la pillola in alto,
 * come un'isola che si apre e si richiude. Chi avvisa chiama alertUser():
 * il momento compare se l'hub è in primo piano, la notifica del browser parte se è permessa.
 */

export type MomentKind = "evento" | "sport" | "timer" | "media" | "chat" | "fatto" | "info" | "pacco" | "scacchi";
export interface Moment {
  id: string;
  kind: MomentKind;
  title: string;
  body?: string;
  href?: string;
  /** colore dell'alone; se manca lo decide il tipo */
  tone?: string;
}

const EVENT = "hub:moment";
let seq = 0;

export function pushMoment(m: Omit<Moment, "id">) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<Moment>(EVENT, { detail: { ...m, id: `${Date.now()}-${seq++}` } }));
}

export function onMoment(cb: (m: Moment) => void) {
  const h = (e: Event) => cb((e as CustomEvent<Moment>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

/** Suono degli avvisi: acceso salvo scelta contraria (Impostazioni › Notifiche), spento con «Non disturbare». */
let soundOn = true;
export const setAlertSound = (on: boolean) => {
  soundOn = on;
};
const lastBeep = { t: 0 };
/** Segnale acustico di un avviso (più avvisi insieme: un suono solo). */
export function alertSound() {
  if (!soundOn || Date.now() - lastBeep.t < 1500) return;
  lastBeep.t = Date.now();
  void import("./sound").then((s) => s.chime());
}

/** Momento nell'hub + notifica del browser (se permessa) + segnale acustico. Restituisce la notifica, per il clic. */
export function alertUser(m: Omit<Moment, "id"> & { tag?: string; onClick?: () => void; silent?: boolean }) {
  pushMoment(m);
  if (!m.silent) alertSound();
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return null;
  // in primo piano basta il momento: la notifica serve quando l'hub è in un'altra scheda
  if (document.visibilityState === "visible" && document.hasFocus()) return null;
  const n = new Notification(m.title, { body: m.body, tag: m.tag, icon: "/logo.png" });
  if (m.onClick)
    n.onclick = () => {
      window.focus();
      m.onClick!();
    };
  return n;
}
