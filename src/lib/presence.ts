"use client";

import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "./supabase";

/**
 * Stato online/offline degli utenti dell'hub.
 * «Online» = ha l'hub aperto e in primo piano (sito o iPhone), tramite un canale presence di Supabase.
 * Chi non c'è mostra «visto alle…», dalla colonna hub_profiles.last_seen.
 */
type Snap = { online: ReadonlySet<string>; seen: Readonly<Record<string, string>> };

let snap: Snap = { online: new Set(), seen: {} };
const subs = new Set<() => void>();
const emit = (next: Partial<Snap>) => {
  snap = { ...snap, ...next };
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const EMPTY: Snap = { online: new Set(), seen: {} };

export function usePresence() {
  return useSyncExternalStore(subscribe, () => snap, () => EMPTY);
}

async function loadSeen() {
  if (!supabase) return;
  const { data } = await supabase.from("hub_profiles").select("user_id,last_seen");
  const seen: Record<string, string> = { ...snap.seen };
  for (const r of (data ?? []) as { user_id: string; last_seen: string | null }[]) {
    if (r.last_seen && (!seen[r.user_id] || r.last_seen > seen[r.user_id])) seen[r.user_id] = r.last_seen;
  }
  emit({ seen });
}

/** Da montare una volta sola (ChatWatcher, sul sito e sull'iPhone): annuncia la propria presenza e ascolta quella degli altri. */
export function usePresenceHost(uid: string | undefined) {
  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const stamp = () =>
      void client
        .from("hub_profiles")
        .update({ last_seen: new Date().toISOString() })
        .eq("user_id", uid)
        .then(() => undefined);

    const ch = client.channel("hub-online", { config: { presence: { key: uid } } });
    let joined = false;
    const visible = () => document.visibilityState === "visible";
    const sync = () => {
      if (!joined) return;
      if (visible()) void ch.track({ at: new Date().toISOString() });
      else void ch.untrack();
    };
    ch.on("presence", { event: "sync" }, () => {
      const ids = new Set(Object.keys(ch.presenceState()));
      // chi è appena uscito: «visto adesso», senza aspettare la rilettura dal database
      const now = new Date().toISOString();
      const seen = { ...snap.seen };
      let changed = false;
      for (const id of snap.online) {
        if (ids.has(id)) continue;
        seen[id] = now;
        changed = true;
      }
      emit(changed ? { online: ids, seen } : { online: ids });
    }).subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      joined = true;
      sync();
    });

    void loadSeen();
    stamp();
    const onVis = () => {
      sync();
      stamp();
      if (visible()) void loadSeen();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", stamp);
    // mentre l'hub è aperto, l'ultimo accesso resta aggiornato (serve se il browser si chiude di colpo)
    const t = window.setInterval(() => visible() && stamp(), 120_000);
    const r = window.setInterval(() => visible() && void loadSeen(), 300_000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", stamp);
      clearInterval(t);
      clearInterval(r);
      void client.removeChannel(ch);
      emit({ online: new Set() });
    };
  }, [uid]);
}

const hm = (d: Date) => d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

/** «Online», «Visto alle 14:32», «Visto ieri alle 9:10», «Visto il 12 dic». */
export function statusText(id: string, p: Snap): string {
  if (p.online.has(id)) return "Online";
  const iso = p.seen[id];
  if (!iso) return "Offline";
  const d = new Date(iso);
  const now = new Date();
  const mins = (now.getTime() - d.getTime()) / 60000;
  if (mins < 1) return "Visto adesso";
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return `Visto alle ${hm(d)}`;
  if (diff === 1) return `Visto ieri alle ${hm(d)}`;
  if (diff < 7) return `Visto ${d.toLocaleDateString("it-IT", { weekday: "long" })} alle ${hm(d)}`;
  return `Visto il ${d.toLocaleDateString("it-IT", { day: "numeric", month: "short" })}`;
}
