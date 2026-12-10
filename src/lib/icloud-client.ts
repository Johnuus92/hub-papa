"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "./apiFetch";

export interface ICloudStatus {
  connected: boolean;
  appleId?: string;
  calendars?: { url: string; name: string; color: string | null; read: boolean; hub: boolean }[];
  error?: string;
}

let cached: ICloudStatus | null = null;
let loading: Promise<ICloudStatus> | null = null;
const listeners = new Set<(s: ICloudStatus) => void>();

export function refreshICloudStatus(): Promise<ICloudStatus> {
  loading = (async () => {
    try {
      const r = await apiFetch("/api/icloud");
      cached = r.ok ? ((await r.json()) as ICloudStatus) : { connected: false };
    } catch {
      cached = { connected: false };
    }
    listeners.forEach((l) => l(cached!));
    loading = null;
    return cached;
  })();
  return loading;
}

export function useICloudStatus(enabled = true) {
  const [s, setS] = useState<ICloudStatus | null>(cached);
  useEffect(() => {
    if (!enabled) return;
    listeners.add(setS);
    if (!cached && !loading) void refreshICloudStatus();
    return () => {
      listeners.delete(setS);
    };
  }, [enabled]);
  return s;
}

export async function connectICloud(appleId: string, password: string) {
  const r = await apiFetch("/api/icloud", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ appleId, password }) });
  const d = (await r.json()) as { error?: string };
  if (!r.ok) throw new Error(d.error ?? "Collegamento non riuscito");
  return refreshICloudStatus();
}

export async function disconnectICloud() {
  await apiFetch("/api/icloud", { method: "DELETE" });
  return refreshICloudStatus();
}

export async function setICloudRead(read: string[]) {
  await apiFetch("/api/icloud", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ read }) });
  return refreshICloudStatus();
}
