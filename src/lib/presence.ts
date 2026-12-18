"use client";

import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "./supabase";

/**
 * Stato degli utenti dell'hub, con i pallini come Teams.
 * Automatico: «Disponibile» se l'hub è aperto e usato, «Assente» dopo 5 minuti fermo o con la scheda in secondo piano,
 * «Offline» se chiuso. Ognuno può anche scegliere Occupato, Non disturbare, Torno subito o Mostra offline.
 * Viaggia su un canale presence di Supabase; per chi è offline resta «visto alle…» (hub_profiles.last_seen).
 */
export type Status = "available" | "away" | "brb" | "busy" | "dnd" | "offline";
/** Scelta manuale salvata nelle impostazioni («auto» = come sopra). */
export type Manual = "auto" | "busy" | "dnd" | "brb" | "away" | "offline";

export const STATUS_LABEL: Record<Status, string> = {
  available: "Disponibile",
  busy: "Occupato",
  dnd: "Non disturbare",
  brb: "Torno subito",
  away: "Assente",
  offline: "Offline",
};
export const MANUAL_CHOICES: { value: Manual; status: Status; label: string; hint?: string }[] = [
  { value: "auto", status: "available", label: "Automatico", hint: "Disponibile o Assente in base a quando usi l'hub" },
  { value: "busy", status: "busy", label: "Occupato" },
  { value: "dnd", status: "dnd", label: "Non disturbare", hint: "Niente avvisi né suoni per i messaggi" },
  { value: "brb", status: "brb", label: "Torno subito" },
  { value: "away", status: "away", label: "Assente" },
  { value: "offline", status: "offline", label: "Mostra offline" },
];

type Snap = { status: Readonly<Record<string, Status>>; online: ReadonlySet<string>; seen: Readonly<Record<string, string>> };

let snap: Snap = { status: {}, online: new Set(), seen: {} };
const subs = new Set<() => void>();
const emit = (next: Partial<Snap>) => {
  snap = { ...snap, ...next };
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const EMPTY: Snap = { status: {}, online: new Set(), seen: {} };

export function usePresence() {
  return useSyncExternalStore(subscribe, () => snap, () => EMPTY);
}
export const statusOf = (id: string, p: Snap): Status => p.status[id] ?? "offline";

async function loadSeen() {
  if (!supabase) return;
  const { data } = await supabase.from("hub_profiles").select("user_id,last_seen");
  const seen: Record<string, string> = { ...snap.seen };
  for (const r of (data ?? []) as { user_id: string; last_seen: string | null }[]) {
    if (r.last_seen && (!seen[r.user_id] || r.last_seen > seen[r.user_id])) seen[r.user_id] = r.last_seen;
  }
  emit({ seen });
}

const IDLE_MS = 5 * 60_000;
let manualNow: Manual = "auto";
let retrack: (() => void) | null = null;

/** Da montare una volta sola (ChatWatcher, sul sito e sull'iPhone): annuncia il proprio stato e ascolta quello degli altri. */
export function usePresenceHost(uid: string | undefined, manual: Manual = "auto") {
  useEffect(() => {
    manualNow = manual;
    retrack?.();
  }, [manual]);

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
    let lastActive = Date.now();
    let sent: Status | null = null;
    const visible = () => document.visibilityState === "visible";
    const mine = (): Status => {
      if (manualNow !== "auto") return manualNow;
      return visible() && Date.now() - lastActive < IDLE_MS ? "available" : "away";
    };
    const push = () => {
      if (!joined) return;
      const s = mine();
      if (s === sent) return;
      sent = s;
      if (s === "offline") void ch.untrack();
      else void ch.track({ status: s, at: new Date().toISOString() });
    };
    retrack = push;

    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ status?: Status }>();
      const status: Record<string, Status> = {};
      for (const [id, metas] of Object.entries(state)) {
        // più dispositivi aperti: vince lo stato «più presente»
        const all = metas.map((m) => m.status ?? "available");
        status[id] = (["available", "busy", "dnd", "brb", "away"] as Status[]).find((s) => all.includes(s)) ?? "available";
      }
      const online = new Set(Object.keys(status));
      // chi è appena uscito: «visto adesso», senza aspettare la rilettura dal database
      const now = new Date().toISOString();
      const seen = { ...snap.seen };
      for (const id of snap.online) {
        if (!online.has(id)) seen[id] = now;
      }
      emit({ status, online, seen });
    }).subscribe((s) => {
      if (s !== "SUBSCRIBED") return;
      joined = true;
      sent = null;
      push();
    });

    const active = () => {
      const was = Date.now() - lastActive >= IDLE_MS;
      lastActive = Date.now();
      if (was) push();
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));

    void loadSeen();
    stamp();
    const onVis = () => {
      if (visible()) {
        lastActive = Date.now();
        void loadSeen();
      }
      push();
      stamp();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", stamp);
    // controlla l'inattività e tiene aggiornato l'ultimo accesso (serve se il browser si chiude di colpo)
    const idle = window.setInterval(push, 30_000);
    const t = window.setInterval(() => visible() && stamp(), 120_000);
    const r = window.setInterval(() => visible() && void loadSeen(), 300_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active));
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", stamp);
      clearInterval(idle);
      clearInterval(t);
      clearInterval(r);
      retrack = null;
      void client.removeChannel(ch);
      emit({ status: {}, online: new Set() });
    };
  }, [uid]);
}

const hm = (d: Date) => d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

/** «Disponibile», «Occupato»…; per chi è offline «Visto alle 14:32», «Visto ieri alle 9:10», «Visto il 12 dic». */
export function statusText(id: string, p: Snap): string {
  const s = statusOf(id, p);
  if (s !== "offline") return STATUS_LABEL[s];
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
