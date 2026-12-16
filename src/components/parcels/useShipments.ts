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

/** Spedizioni lette da Gmail, con cache di 30 minuti nel browser. */
export function useShipments(auto = true) {
  const { status } = useGoogleStatus();
  const [data, setData] = useState<Cache | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await apiFetch("/api/google/spedizioni");
      const d = (await r.json()) as { shipments?: Shipment[]; error?: string };
      if (!r.ok) throw new Error(d.error || "Errore");
      const c = { at: nowMs(), shipments: d.shipments ?? [] };
      setData(c);
      localStorage.setItem(KEY, JSON.stringify(c));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let c: Cache | null = null;
    try {
      c = JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cache locale
    if (c) setData(c);
    if (auto && status?.connected && (!c || nowMs() - c.at > MAX_AGE)) void refresh();
  }, [auto, status?.connected, refresh]);

  // con l'hub aperto si ricontrolla la posta ogni 30 minuti (pacchi pronti per il ritiro, in consegna)
  useEffect(() => {
    if (!auto || !status?.connected) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, MAX_AGE);
    return () => clearInterval(t);
  }, [auto, status?.connected, refresh]);

  return { shipments: data?.shipments ?? [], checkedAt: data?.at ?? null, loading, error, refresh, connected: !!status?.connected, status };
}
