"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { applyTheme, ATMO_KEY, themeId } from "./themes";
import { atmoNow, atmosphereTokens, loadAtmo, type AtmoData, type Phase, type Sky } from "./atmosphere";

/* Stato attuale di Atmosphere (fase e cielo), letto dal selettore dei temi. */
type AtmoState = { phase: Phase; sky: Sky; estimated: boolean } | null;
let atmo: AtmoState = null;
const subs = new Set<() => void>();
const setAtmo = (a: AtmoState) => {
  atmo = a;
  subs.forEach((f) => f());
};
export const useAtmosphereState = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => atmo,
    () => null,
  );

const REFRESH = "hub:atmo-aggiorna";
/** «Aggiorna condizioni»: rilegge subito meteo e alba/tramonto. */
export const refreshAtmosphere = () => window.dispatchEvent(new Event(REFRESH));

/**
 * Applica il tema scelto a <html>. Con Atmosphere ricalcola la fase ogni minuto e rilegge il meteo ogni 30 minuti
 * (dalla cache di Open-Meteo); i colori cambiano con una transizione morbida, tranne se si preferisce meno movimento.
 */
export function useThemeEngine(skin: string | undefined, city: { lat: number; lon: number } | null) {
  const id = themeId(skin);
  const lat = city?.lat;
  const lon = city?.lon;
  const last = useRef("");

  useEffect(() => {
    const root = document.documentElement;
    if (id !== "atmosphere") {
      applyTheme(root, id);
      last.current = "";
      setAtmo(null);
      return;
    }
    let data: AtmoData | null = null;
    let alive = true;
    let shiftTimer: ReturnType<typeof setTimeout> | undefined;
    const paint = () => {
      const now = atmoNow(data);
      const sig = `${now.phase}|${now.sky}`;
      setAtmo(now);
      if (sig === last.current) return;
      const tokens = atmosphereTokens(now.phase, now.sky);
      const smooth = last.current !== "" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (smooth) {
        root.classList.add("hub-atmo-shift");
        clearTimeout(shiftTimer);
        shiftTimer = setTimeout(() => root.classList.remove("hub-atmo-shift"), 900);
      }
      last.current = sig;
      applyTheme(root, id, tokens);
      try {
        localStorage.setItem(ATMO_KEY, JSON.stringify({ tokens, phase: now.phase, sky: now.sky }));
      } catch {}
    };
    const load = (force = false) =>
      loadAtmo(lat != null && lon != null ? { lat, lon } : null, force).then((d) => {
        if (!alive) return;
        data = d;
        paint();
      });
    paint();
    void load();
    const tick = setInterval(paint, 60_000);
    const reload = setInterval(() => void load(), 30 * 60_000);
    const onRefresh = () => void load(true);
    window.addEventListener(REFRESH, onRefresh);
    return () => {
      alive = false;
      clearInterval(tick);
      clearInterval(reload);
      clearTimeout(shiftTimer);
      window.removeEventListener(REFRESH, onRefresh);
    };
  }, [id, lat, lon]);
}
