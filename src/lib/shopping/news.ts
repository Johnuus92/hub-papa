"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Novità nella lista della spesa fatte da altri (aggiunte, articoli presi, modifiche):
 * accendono il pallino nel menu finché non si apre la lista. Il conteggio resta anche ricaricando la pagina.
 */
const KEY = "hub:spesa-novita";
let n = 0;
let loaded = false;
const subs = new Set<() => void>();
const load = () => {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  n = Number(localStorage.getItem(KEY)) || 0;
};
const emit = () => {
  try {
    localStorage.setItem(KEY, String(n));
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
    emit();
  },
  clear() {
    load();
    if (!n) return;
    n = 0;
    emit();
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
  useEffect(() => {
    shoppingOpen(true);
    const vis = () => document.visibilityState === "visible" && spesaNews.clear();
    document.addEventListener("visibilitychange", vis);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      shoppingOpen(false);
    };
  }, []);
}
