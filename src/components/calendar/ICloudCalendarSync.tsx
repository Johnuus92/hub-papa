"use client";

import { useEffect, useMemo, useState } from "react";
import { useHub } from "@/lib/store";
import { apiFetch } from "@/lib/apiFetch";
import { useICloudStatus } from "@/lib/icloud-client";
import { buildSyncItems } from "./GoogleCalendarSync";

type SyncState = { at: number | null; status: "idle" | "sync" | "ok" | "errore"; message: string };
let syncState: SyncState = { at: null, status: "idle", message: "" };
const subs = new Set<(s: SyncState) => void>();
const set = (s: Partial<SyncState>) => {
  syncState = { ...syncState, ...s };
  subs.forEach((f) => f(syncState));
};
const forceSubs = new Set<() => void>();

export function useICloudSync() {
  const [s, setS] = useState(syncState);
  useEffect(() => {
    subs.add(setS);
    return () => {
      subs.delete(setS);
    };
  }, []);
  return { ...s, syncNow: () => forceSubs.forEach((f) => f()) };
}

/** Tiene allineato il calendario iCloud «Hub personale» con eventi, scadenze, ferie e permessi dell'hub. */
export default function ICloudCalendarSync() {
  const { state, session } = useHub();
  const status = useICloudStatus();
  const [force, setForce] = useState(0);
  useEffect(() => {
    const f = () => setForce((n) => n + 1);
    forceSubs.add(f);
    return () => {
      forceSubs.delete(f);
    };
  }, []);

  const day = new Date().toLocaleDateString("en-CA");
  const items = useMemo(() => buildSyncItems(state, day), [state, day]);
  const sig = useMemo(() => JSON.stringify(items), [items]);

  useEffect(() => {
    if (!status?.connected || !session) return;
    // «v2» e il giorno nella firma: almeno una volta al giorno si riallinea comunque col server, così ciò che
    // non deve stare sul calendario esterno (per esempio le partite mandate da una scheda vecchia) viene tolto
    const storeKey = `hub-icloud-sig:v2:${session.user.id}`;
    const stamp = `${day}|${sig}`;
    if (force === 0 && localStorage.getItem(storeKey) === stamp) return;
    const t = setTimeout(async () => {
      set({ status: "sync", message: "" });
      try {
        // il server lavora a blocchi: si ripete finché ha finito (al massimo 8 giri)
        const d = { created: 0, updated: 0, removed: 0 };
        let more = true;
        for (let round = 0; round < 8; round++) {
          const r = await apiFetch("/api/icloud/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) });
          const x = await r.json();
          if (!r.ok) throw new Error(x.error);
          d.created += x.created;
          d.updated += x.updated;
          d.removed += x.removed;
          more = !!x.more;
          if (!more) break;
        }
        // se resta lavoro (molti eventi da togliere o qualche errore) non si segna come fatto: riprende alla prossima apertura
        if (!more) localStorage.setItem(storeKey, stamp);
        set({ status: "ok", at: Date.now(), message: `${d.created} aggiunti, ${d.updated} aggiornati, ${d.removed} tolti` });
      } catch (e) {
        set({ status: "errore", message: (e as Error).message });
      }
    }, force ? 0 : 5000);
    return () => clearTimeout(t);
  }, [sig, day, items, status?.connected, session, force]);

  return null;
}
