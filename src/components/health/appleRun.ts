"use client";

import { useEffect, useRef } from "react";
import type { useHealth } from "./useHealth";

/** Nome del Comando Rapido: deve restare «Hub Salute» (è quello del link iCloud). */
export const SHORTCUT_NAME = "Hub Salute";
const LAST = "hub:salute:lancio";
/** Ogni quanto rilanciare da solo il comando quando si apre Salute. */
const EVERY = 2 * 3600_000;

export function isIPhone() {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPod/.test(navigator.userAgent) || (/iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** Apre l'app Comandi e lancia «Hub Salute» (manda all'hub gli ultimi 7 giorni). */
export function runAppleShortcut() {
  try {
    localStorage.setItem(LAST, String(Date.now()));
  } catch {
    /* niente */
  }
  location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}`;
}

/**
 * All'apertura di Salute sull'iPhone lancia da solo il comando, se è installato
 * (l'hub ha già ricevuto dati da Apple) e l'ultimo invio ha più di 2 ore.
 * Così ai familiari non serve creare l'automazione in Comandi.
 * Quando si torna all'hub i dati vengono ricaricati.
 */
export function useAppleAutoRun(h: ReturnType<typeof useHealth>) {
  const done = useRef(false);
  const { phone, reload, reloadLinks } = h;

  useEffect(() => {
    if (done.current || !phone || !isIPhone()) return;
    const isApple = phone.last_report?.source === "apple";
    if (!isApple) return;
    const now = Date.now();
    const lastSent = phone.last_used ? Date.parse(phone.last_used) : 0;
    let lastRun = 0;
    try {
      lastRun = Number(localStorage.getItem(LAST) || 0);
    } catch {
      /* niente */
    }
    done.current = true;
    if (now - lastSent < EVERY || now - lastRun < EVERY) return;
    runAppleShortcut();
  }, [phone]);

  // Al ritorno dall'app Comandi: ricarica dati e stato dell'ultimo invio.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== "visible") return;
      let lastRun = 0;
      try {
        lastRun = Number(localStorage.getItem(LAST) || 0);
      } catch {
        /* niente */
      }
      if (Date.now() - lastRun > 10 * 60_000) return;
      setTimeout(() => void Promise.all([reload(), reloadLinks()]), 1500);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [reload, reloadLinks]);
}
