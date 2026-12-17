"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { supabase } from "@/lib/supabase";
import { useHub } from "@/lib/store";
import { addDays, bestByDay, dayOf, type HealthRow, type HealthSource } from "@/lib/health";

export interface ProviderLink {
  provider: "whoop" | "garmin";
  connected: boolean;
  label: string | null;
  syncedAt: string | null;
  error: string | null;
}
export interface PhoneStatus {
  created_at: string;
  last_used: string | null;
  last_report: { source?: HealthSource; saved?: number; lines?: number; unknown?: string[]; types?: string[]; device?: string; at?: string } | null;
}

const DAYS = 90;
const CACHE = "hub:salute:v1";

/** Dati di salute dell'utente (ultimi 90 giorni), collegamenti e codice per i telefoni. Condiviso da sito e app iPhone. */
export function useHealth() {
  const { session, state, update } = useHub();
  const uid = session?.user.id ?? null;
  const [rows, setRows] = useState<HealthRow[]>([]);
  const [links, setLinks] = useState<ProviderLink[]>([]);
  const [ready, setReady] = useState({ whoop: false, garmin: false });
  const [phone, setPhone] = useState<PhoneStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [missingTables, setMissingTables] = useState(false);

  const loadRows = useCallback(async () => {
    if (!supabase || !uid) return;
    const from = addDays(dayOf(new Date()), -DAYS);
    const all: HealthRow[] = [];
    for (let page = 0; page < 40; page++) {
      const { data, error: e } = await supabase
        .from("health_samples")
        .select("source, metric, day, k, value, at, meta")
        .gte("day", from)
        .order("day", { ascending: true })
        .order("metric")
        .order("source")
        .order("k")
        .range(page * 1000, page * 1000 + 999);
      if (e) {
        if (/health_samples|relation|schema cache/i.test(e.message)) setMissingTables(true);
        else setError(e.message);
        return;
      }
      all.push(...((data ?? []) as HealthRow[]));
      if (!data || data.length < 1000) break;
    }
    setRows(all);
    try {
      localStorage.setItem(`${CACHE}:${uid}`, JSON.stringify(all));
    } catch {
      /* spazio pieno: niente cache */
    }
  }, [uid]);

  const loadLinks = useCallback(async () => {
    try {
      const r = await apiFetch("/api/salute/collegamenti");
      const d = (await r.json().catch(() => ({ error: "Il server non risponde" }))) as { links?: ProviderLink[]; whoopReady?: boolean; garminReady?: boolean; error?: string };
      if (!r.ok) throw new Error(d.error || "Errore");
      setLinks(d.links ?? []);
      setReady({ whoop: !!d.whoopReady, garmin: !!d.garminReady });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Errore";
      if (msg.includes("salute.sql")) setMissingTables(true);
    }
    if (supabase && uid) {
      const { data } = await supabase.from("health_codes").select("created_at, last_used, last_report").eq("user_id", uid).maybeSingle();
      setPhone((data as PhoneStatus | null) ?? null);
    }
  }, [uid]);

  /** Legge i dati nuovi da Whoop e Garmin, poi ricarica tutto. */
  const sync = useCallback(
    async (force = false) => {
      setSyncing(true);
      setError("");
      try {
        const r = await apiFetch(`/api/salute/aggiorna${force ? "?forza=1" : ""}`, { method: "POST" });
        const d = (await r.json().catch(() => ({ error: "Il server non risponde, riprova tra poco" }))) as Record<string, unknown>;
        if (!r.ok) throw new Error(typeof d.error === "string" ? d.error : "Errore");
        const errs = Object.entries(d)
          .filter((e): e is [string, { ok: boolean; error?: string }] => !!e[1] && typeof e[1] === "object" && !(e[1] as { ok: boolean }).ok)
          .map(([k, v]) => `${k === "whoop" ? "Whoop" : "Garmin"}: ${v.error}`);
        if (errs.length) setError(errs.join(" · "));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Errore");
      } finally {
        await Promise.all([loadRows(), loadLinks()]);
        setSyncing(false);
      }
    },
    [loadRows, loadLinks],
  );

  useEffect(() => {
    if (!uid) return;
    try {
      const cached = JSON.parse(localStorage.getItem(`${CACHE}:${uid}`) ?? "null") as HealthRow[] | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- cache locale, poi i dati aggiornati
      if (cached) setRows(cached);
    } catch {
      /* niente cache */
    }
    void (async () => {
      await Promise.all([loadRows(), loadLinks()]);
      setLoading(false);
      await sync(false);
    })();
  }, [uid, loadRows, loadLinks, sync]);

  /** Codice personale per Comando Rapido e app Android (salvato anche nell'hub per poterlo ricopiare). */
  const newCode = useCallback(async () => {
    if (!supabase) throw new Error("Serve l'accesso con Google");
    const { data, error: e } = await supabase.rpc("health_new_code");
    if (e) throw new Error(e.message);
    const code = String(data);
    update((s) => ({ ...s, settings: { ...s.settings, healthCode: code } }));
    await loadLinks();
    return code;
  }, [update, loadLinks]);

  const best = useMemo(() => bestByDay(rows, state.settings.healthPrefs ?? {}), [rows, state.settings.healthPrefs]);
  const sources = useMemo(() => new Set(rows.map((r) => r.source)), [rows]);
  const workouts = useMemo(() => rows.filter((r) => r.metric === "workout").sort((a, b) => (b.at ?? b.day).localeCompare(a.at ?? a.day)), [rows]);

  return {
    rows, best, sources, workouts, links, ready, phone, loading, syncing, error, missingTables,
    code: state.settings.healthCode ?? null,
    sync, newCode, reloadLinks: loadLinks, reload: loadRows,
    signedIn: !!uid,
  };
}

export async function connectWhoop() {
  const r = await apiFetch("/api/salute/whoop/inizio", { method: "POST" });
  const d = (await r.json()) as { url?: string; error?: string };
  if (!r.ok || !d.url) throw new Error(d.error || "Errore");
  return d.url;
}

export async function connectGarmin(key: string) {
  const r = await apiFetch("/api/salute/garmin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
  const d = (await r.json()) as { error?: string };
  if (!r.ok) throw new Error(d.error || "Errore");
}

export async function disconnect(provider: "whoop" | "garmin", dropData: boolean) {
  const r = await apiFetch(`/api/salute/collegamenti?fonte=${provider}${dropData ? "&dati=1" : ""}`, { method: "DELETE" });
  if (!r.ok) throw new Error(((await r.json()) as { error?: string }).error || "Errore");
}

/** Indirizzo a cui il telefono manda i dati (sempre il sito, anche dall'app iPhone). */
export function ingestUrl() {
  const web = process.env.NEXT_PUBLIC_HUB_WEB_URL || (typeof location !== "undefined" ? location.origin : "");
  return `${web.replace(/\/$/, "")}/api/salute/ricevi`;
}

/** Link iCloud del Comando Rapido «Hub Salute» già pronto (impostato da Pierluigi una volta sola). */
export const SHORTCUT_URL = process.env.NEXT_PUBLIC_SALUTE_COMANDO_URL || "";
/** APK dell'app Android «Hub Salute». */
export const ANDROID_APK_URL = process.env.NEXT_PUBLIC_SALUTE_APK_URL || "https://github.com/Johnuus92/hub-papa/releases/latest/download/hub-salute.apk";
