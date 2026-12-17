"use client";

import { supabase } from "@/lib/supabase";
import type { PushPrefs } from "./push-cats";

/**
 * Notifiche push sull'iPhone: funzionano solo con l'app aperta dall'icona sulla schermata Home
 * (iOS 16.4 o più recente). Il permesso si chiede con un tocco, mai da soli.
 */

export type PushStatus = "non-supportato" | "da-home" | "negato" | "spento" | "acceso";

export const isStandalone = () =>
  typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

const hasPush = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIos = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

/**
 * Sull'iPhone le notifiche di sistema arrivano solo dal server push, che rispetta le spunte di
 * Impostazioni › Notifiche. I controlli interni riusati dal sito (video, scadenze, partite…) mostrano
 * solo l'avviso dentro l'app: la loro notifica di sistema viene zittita, così niente doppioni
 * e niente avvisi di categorie spente.
 */
export function silenceLocalNotifications() {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  const Real = window.Notification;
  if ((Real as unknown as { hubSilent?: boolean }).hubSilent) return;
  class Silent {
    static hubSilent = true;
    static get permission() {
      return Real.permission;
    }
    static requestPermission(...a: Parameters<typeof Notification.requestPermission>) {
      return Real.requestPermission(...a);
    }
    onclick: ((this: Notification, ev: Event) => unknown) | null = null;
    close() {}
    addEventListener() {}
    removeEventListener() {}
  }
  window.Notification = Silent as unknown as typeof Notification;
}

/** Registra il service worker (all'avvio dell'app): serve per ricevere le notifiche. */
export function registerSW() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
}

async function currentSub(): Promise<PushSubscription | null> {
  if (!hasPush()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function pushStatus(): Promise<{ status: PushStatus; endpoint?: string; prefs?: PushPrefs }> {
  if (!hasPush()) return { status: isIos() && !isStandalone() ? "da-home" : "non-supportato" };
  if (isIos() && !isStandalone()) return { status: "da-home" };
  if (Notification.permission === "denied") return { status: "negato" };
  const sub = await currentSub();
  if (!sub || Notification.permission !== "granted") return { status: "spento" };
  let prefs: PushPrefs = {};
  if (supabase) {
    const { data } = await supabase.from("push_subs").select("prefs").eq("endpoint", sub.endpoint).maybeSingle();
    if (!data) return { status: "spento", endpoint: sub.endpoint }; // iscrizione persa sul server: va rifatta
    prefs = (data.prefs ?? {}) as PushPrefs;
  }
  return { status: "acceso", endpoint: sub.endpoint, prefs };
}

const toBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function publicKey(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const { data } = await supabase!.rpc("push_public_key");
    if (data) return data as string;
    // la prima volta la chiave la crea il server: gli si chiede un giro e si riprova
    if (i === 0) await supabase!.rpc("push_test");
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error("Il servizio delle notifiche non risponde. Riprova tra qualche minuto.");
}

/** Accende le notifiche su questo dispositivo (va chiamata dal tocco su un bottone). */
export async function enablePush(prefs: PushPrefs): Promise<string> {
  if (!supabase) throw new Error("Per le notifiche serve l'accesso con il tuo account.");
  // il permesso va chiesto per primo, finché vale il tocco
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error(perm === "denied" ? "Hai negato il permesso. Riattivalo da Impostazioni › Notifiche › Hub sull'iPhone." : "Permesso non concesso.");
  registerSW();
  const reg = await navigator.serviceWorker.ready;
  const key = await publicKey();
  let sub = await reg.pushManager.getSubscription();
  if (sub && sub.options.applicationServerKey) {
    const cur = new Uint8Array(sub.options.applicationServerKey);
    const want = toBytes(key);
    if (cur.length !== want.length || cur.some((b, i) => b !== want[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase.rpc("push_subscribe", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_prefs: prefs, p_device: navigator.userAgent.slice(0, 200) });
  if (error) throw new Error(error.message);
  return j.endpoint;
}

export async function savePushPrefs(endpoint: string, prefs: PushPrefs) {
  if (!supabase) return;
  const { error } = await supabase.from("push_subs").update({ prefs, updated_at: new Date().toISOString() }).eq("endpoint", endpoint);
  if (error) throw new Error(error.message);
}

export async function disablePush(endpoint?: string) {
  const sub = await currentSub();
  const ep = endpoint ?? sub?.endpoint;
  await sub?.unsubscribe().catch(() => false);
  if (supabase && ep) await supabase.from("push_subs").delete().eq("endpoint", ep);
}

export async function testPush() {
  if (!supabase) return;
  const { error } = await supabase.rpc("push_test");
  if (error) throw new Error(error.message);
}
