"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useHub } from "@/lib/store";

/**
 * Novità nella lista della spesa fatte da altri (aggiunte, articoli presi, modifiche):
 * accendono il pallino nel menu finché non si apre la lista. Il conteggio resta anche ricaricando la pagina.
 */
const KEY = "hub:spesa-novita";
const AT = "hub:spesa-novita-at";
let n = 0;
let lastAt = 0; // quando è arrivata l'ultima novità
let loaded = false;
const subs = new Set<() => void>();
const load = () => {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  n = Number(localStorage.getItem(KEY)) || 0;
  lastAt = Number(localStorage.getItem(AT)) || 0;
};
const emit = () => {
  try {
    localStorage.setItem(KEY, String(n));
    localStorage.setItem(AT, String(lastAt));
  } catch {
    /* modalità privata */
  }
  subs.forEach((f) => f());
};

/** Vero mentre la lista della spesa è aperta e visibile: le novità si vedono già, niente pallino né avviso. */
let open = false;
export const shoppingOpen = (v: boolean) => {
  open = v;
  if (v) spesaNews.clear();
};
export const isShoppingOpen = () => open && document.visibilityState === "visible";

export const spesaNews = {
  add(k = 1) {
    load();
    n += k;
    lastAt = Date.now();
    emit();
  },
  clear() {
    load();
    if (!n) return;
    n = 0;
    emit();
  },
  /** La lista è stata aperta su un altro dispositivo dopo le novità: il pallino si spegne anche qui. */
  seenElsewhere(at: number) {
    load();
    if (n && at >= lastAt) spesaNews.clear();
  },
  count() {
    load();
    return n;
  },
};

export function useSpesaNews() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      // un'altra scheda ha aperto la lista o ricevuto novità
      const st = (e: StorageEvent) => {
        if (e.key !== KEY) return;
        n = Number(e.newValue) || 0;
        f();
      };
      window.addEventListener("storage", st);
      return () => {
        subs.delete(f);
        window.removeEventListener("storage", st);
      };
    },
    () => (load(), n),
    () => 0,
  );
}

/** Da usare nella pagina della lista: finché è aperta le novità sono già sotto gli occhi. */
export function useShoppingOpen() {
  const { update } = useHub();
  useEffect(() => {
    // segna la lista come vista per tutti i dispositivi (solo se c'erano novità, per non salvare a vuoto)
    const seen = () => {
      if (!spesaNews.count()) return;
      const at = Date.now();
      update((s) => ({ ...s, shopping: { ...s.shopping, seenAt: at } }));
    };
    seen();
    shoppingOpen(true);
    const vis = () => {
      if (document.visibilityState !== "visible") return;
      seen();
      spesaNews.clear();
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      shoppingOpen(false);
    };
  }, [update]);
}
