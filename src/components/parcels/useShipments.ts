"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { useGoogleStatus } from "@/lib/google-client";
import type { Shipment } from "@/lib/shipments";

const KEY = "hub:spedizioni:v2";
/** Oltre questa età, all'apertura o al ritorno sull'app si rilegge la posta. */
const MAX_AGE = 5 * 60_000;
/** Con l'hub aperto e in vista si ricontrolla comunque ogni 15 minuti. */
const EVERY = 15 * 60_000;
/** Dopo un rifiuto di Gmail per troppe richieste si aspetta prima di riprovare da soli. */
const PAUSE_KEY = "hub:spedizioni:pausa";
const PAUSE = 2 * 60_000;
/** Un controllo più recente di così (anche da un'altra scheda) basta: non si richiama Gmail. */
const RECENT = 60_000;

interface Cache {
  at: number;
  shipments: Shipment[];
}

export function readCachedShipments(): Shipment[] {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "null") as Cache | null)?.shipments ?? [];
  } catch {
    return [];
  }
}

// Una sola copia condivisa da tutte le parti dell'hub (Oggi, Spedizioni, avvisi):
// così mostrano sempre lo stesso andamento e la posta si legge una volta sola.
let data: Cache | null | undefined;
let loading = false;
let error = "";
let inflight: Promise<void> | null = null;
let snap = { data: null as Cache | null, loading, error };
const subs = new Set<() => void>();
const emit = () => {
  snap = { data: data ?? null, loading, error };
  subs.forEach((f) => f());
};
function load() {
  if (data !== undefined) return;
  try {
    data = JSON.parse(localStorage.getItem(KEY) ?? "null") as Cache | null;
  } catch {
    data = null;
  }
  snap = { data, loading, error };
}
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const getSnap = () => {
  load();
  return snap;
};
const SERVER = { data: null, loading: false, error: "" };

function readStored(): Cache | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Cache | null;
  } catch {
    return null;
  }
}

async function fetchNow(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force) {
    // un'altra scheda o un altro riquadro ha appena controllato: si usa il suo risultato
    const c = readStored();
    if (c && Date.now() - c.at < RECENT) {
      if (!data || c.at > data.at) {
        data = c;
        emit();
      }
      return;
    }
    if (Number(localStorage.getItem(PAUSE_KEY) ?? 0) > Date.now()) return;
  }
  loading = true;
  error = "";
  emit();
  inflight = (async () => {
    try {
      const r = await apiFetch("/api/google/spedizioni");
      const d = (await r.json()) as { shipments?: Shipment[]; error?: string };
      if (r.status === 429) localStorage.setItem(PAUSE_KEY, String(Date.now() + PAUSE));
      if (!r.ok) throw new Error(d.error || "Errore");
      data = { at: Date.now(), shipments: d.shipments ?? [] };
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      error = e instanceof Error ? e.message : "Errore";
    } finally {
      loading = false;
      inflight = null;
      emit();
    }
  })();
  return inflight;
}

const stale = () => {
  load();
  return !data || Date.now() - data.at > MAX_AGE;
};

/** Spedizioni lette da Gmail; si rileggono all'apertura e al ritorno sull'hub se più vecchie di 5 minuti. */
export function useShipments(auto = true) {
  const { status } = useGoogleStatus();
  const s = useSyncExternalStore(subscribe, getSnap, () => SERVER);
  const refresh = useCallback(() => fetchNow(true), []);
  const connected = !!status?.connected;

  useEffect(() => {
    if (!auto || !connected) return;
    if (stale()) void fetchNow();
    const onVis = () => {
      if (document.visibilityState === "visible" && stale()) void fetchNow();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pageshow", onVis);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void fetchNow();
    }, EVERY);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pageshow", onVis);
    };
  }, [auto, connected]);

  return { shipments: s.data?.shipments ?? [], checkedAt: s.data?.at ?? null, loading: s.loading, error: s.error, refresh, connected, status };
}
