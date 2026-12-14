"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "./apiFetch";

export interface GoogleStatus {
  configured: boolean;
  connected: boolean;
  email: string | null;
  drive?: boolean; // permesso per la cartella «Hub personale» su Google Drive
  youtube?: boolean; // permesso di leggere le iscrizioni YouTube
}

let cached: GoogleStatus | null = null;
const listeners = new Set<(s: GoogleStatus) => void>();

export async function refreshGoogleStatus(): Promise<GoogleStatus> {
  try {
    const r = await apiFetch("/api/google/status");
    cached = r.ok ? ((await r.json()) as GoogleStatus) : { configured: false, connected: false, email: null };
  } catch {
    cached = { configured: false, connected: false, email: null };
  }
  listeners.forEach((l) => l(cached!));
  return cached;
}

export function useGoogleStatus() {
  const [s, setS] = useState<GoogleStatus | null>(cached);
  useEffect(() => {
    listeners.add(setS);
    if (!cached) refreshGoogleStatus();
    return () => {
      listeners.delete(setS);
    };
  }, []);
  const disconnect = useCallback(async () => {
    await apiFetch("/api/google/status", { method: "DELETE" });
    await refreshGoogleStatus();
  }, []);
  return { status: s, disconnect };
}

/** Avvia il collegamento: Google chiede il consenso e torna su /google/collegato. */
export async function connectGoogle(returnTo = window.location.pathname) {
  const state = crypto.randomUUID();
  sessionStorage.setItem("hub-google-state", state);
  sessionStorage.setItem("hub-google-return", returnTo);
  const r = await apiFetch(`/api/google/auth-url?state=${state}`);
  const d = (await r.json()) as { url?: string; error?: string };
  if (!d.url) throw new Error(d.error ?? "Collegamento non disponibile");
  window.location.href = d.url;
}
