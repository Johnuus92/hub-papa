"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { useGoogleStatus } from "@/lib/google-client";
import type { Shipment } from "@/lib/shipments";

const KEY = "hub:spedizioni:v2";
const MAX_AGE = 30 * 60_000;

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

const nowMs = () => Date.now();
const PAUSE_KEY = "hub:spedizioni:pausa";

function readCache(): Cache | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Cache | null;
  } catch {
    return null;
  }
}

/**
 * Una sola ricerca alla volta per tutto l'hub: la home, il controllo pacchi e la pagina
 * Spedizioni usano questo hook insieme, e prima facevano ognuno la propria ricerca in Gmail.
 */
let inflight: Promise<Cache> | null = null;
const listeners = new Set<(c: Cache) => void>();

async function fetchShipments(force: boolean): Promise<Cache | null> {
  const c = readCache();
  // un'altra scheda (o l'app) ha appena controllato: si usa il suo risultato
  if (!force && c && nowMs() - c.at < MAX_AGE - 60_000) return c;
  // dopo un rifiuto di Gmail per troppe richieste si aspetta prima di riprovare
  if (!force && Number(localStorage.getItem(PAUSE_KEY) ?? 0) > nowMs()) return c;
  if (!inflight)
    inflight = (async () => {
      const r = await apiFetch("/api/google/spedizioni");
      const d = (await r.json()) as { shipments?: Shipment[]; error?: string };
      if (r.status === 429) localStorage.setItem(PAUSE_KEY, String(nowMs() + 2 * 60_000));
      if (!r.ok) throw new Error(d.error || "Errore");
      const nc = { at: nowMs(), shipments: d.shipments ?? [] };
      localStorage.setItem(KEY, JSON.stringify(nc));
      listeners.forEach((l) => l(nc));
      return nc;
    })().finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Spedizioni lette da Gmail, con cache di 30 minuti nel browser. */
export function useShipments(auto = true) {
  const { status } = useGoogleStatus();
  const [data, setData] = useState<Cache | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    listeners.add(setData);
    return () => {
      listeners.delete(setData);
    };
  }, []);

  const load = useCallback(async (force: boolean) => {
    setLoading(true);
    setError("");
    try {
      const c = await fetchShipments(force);
      if (c) setData(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = readCache();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cache locale
    if (c) setData(c);
    if (auto && status?.connected && (!c || nowMs() - c.at > MAX_AGE)) void load(false);
  }, [auto, status?.connected, load]);

  // con l'hub aperto si ricontrolla la posta ogni 30 minuti (pacchi pronti per il ritiro, in consegna)
  useEffect(() => {
    if (!auto || !status?.connected) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load(false);
    }, MAX_AGE);
    return () => clearInterval(t);
  }, [auto, status?.connected, load]);

  const refresh = useCallback(() => load(true), [load]);

  return { shipments: data?.shipments ?? [], checkedAt: data?.at ?? null, loading, error, refresh, connected: !!status?.connected, status };
}
