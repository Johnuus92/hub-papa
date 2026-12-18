"use client";

import { useEffect, useState } from "react";

import { apiFetch } from "./apiFetch";

const TTL = 10 * 60 * 1000;
const cache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

export async function getJson<T>(url: string, force = false): Promise<T> {
  const hit = cache.get(url);
  if (!force && hit && Date.now() - hit.at < TTL) return hit.data as T;
  if (inflight.has(url)) return inflight.get(url) as Promise<T>;
  const p = apiFetch(url)
    .then(async (r) => {
      const data = await r.json();
      // servizio momentaneamente sovraccarico (es. Gmail): meglio mostrare l'ultimo dato buono
      if (r.status === 429 && hit) return hit.data;
      if (!r.ok) throw new Error((data as { error?: string }).error ?? `Errore ${r.status}`);
      cache.set(url, { at: Date.now(), data });
      return data;
    })
    .finally(() => inflight.delete(url));
  inflight.set(url, p);
  return p as Promise<T>;
}

export interface Multi<T> {
  results: Record<string, T>;
  errors: Record<string, string>;
  loading: boolean;
  updatedAt: number | null;
}

/** Scarica più URL in parallelo; ogni risultato è indicizzato per chiave. */
export function useMultiJson<T>(entries: { key: string; url: string }[], refresh = 0): Multi<T> {
  const sig = entries.map((e) => e.key + "|" + e.url).join("\n");
  const [state, setState] = useState<Multi<T>>({ results: {}, errors: {}, loading: entries.length > 0, updatedAt: null });

  useEffect(() => {
    let cancelled = false;
    const list = sig ? sig.split("\n").map((l) => { const [key, url] = l.split("|"); return { key, url }; }) : [];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- avvio caricamento
    setState((s) => ({ ...s, loading: list.length > 0 }));
    // al massimo 6 richieste insieme (con tante iscrizioni YouTube sarebbero centinaia)
    const rs: { key: string; d: T | null; err: string | null }[] = [];
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const e = list[next++];
        rs.push(
          await getJson<T>(e.url, refresh > 0)
            .then((d) => ({ key: e.key, d, err: null as string | null }))
            .catch((err: Error) => ({ key: e.key, d: null, err: err.message })),
        );
      }
    };
    Promise.all(Array.from({ length: Math.min(6, list.length) }, worker)).then(() => {
      if (cancelled) return;
      const results: Record<string, T> = {};
      const errors: Record<string, string> = {};
      for (const r of rs) {
        if (r.err) errors[r.key] = r.err;
        else results[r.key] = r.d as T;
      }
      setState({ results, errors, loading: false, updatedAt: Date.now() });
    });
    return () => {
      cancelled = true;
    };
  }, [sig, refresh]);

  return state;
}

export function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "adesso";
  if (diff < 3600) return `${Math.floor(diff / 60)} min fa`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ore fa`;
  if (diff < 7 * 86400) {
    const d = Math.floor(diff / 86400);
    return d === 1 ? "ieri" : `${d} giorni fa`;
  }
  return new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}
