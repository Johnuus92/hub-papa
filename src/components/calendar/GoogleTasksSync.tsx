"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useHub } from "@/lib/store";
import { apiFetch } from "@/lib/apiFetch";
import { useGoogleStatus } from "@/lib/google-client";
import { buildTaskItems, type GTaskSyncResult } from "@/lib/gtasks";
import { completeTask, newTask } from "@/lib/work";

const EVERY = 5 * 60_000; // per leggere le spunte fatte sul telefono

/** Tiene allineate le attività dell'hub con Google Tasks (lista «Hub personale»), nei due sensi. */
export default function GoogleTasksSync() {
  const { state, update, session } = useHub();
  const { status } = useGoogleStatus();
  const { items, removed } = useMemo(() => buildTaskItems(state), [state]);
  const sig = useMemo(() => JSON.stringify({ items, removed }), [items, removed]);
  const [tick, setTick] = useState(0);
  const busy = useRef(false);
  const latest = useRef({ items, removed });
  useEffect(() => {
    latest.current = { items, removed };
  }, [items, removed]);

  // ogni 5 minuti e quando si torna sulla pagina: legge le novità da Google
  useEffect(() => {
    const go = () => document.visibilityState === "visible" && setTick((n) => n + 1);
    const t = setInterval(go, EVERY);
    document.addEventListener("visibilitychange", go);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", go);
    };
  }, []);

  useEffect(() => {
    if (!status?.connected || !status.tasks || !session) return;
    const t = setTimeout(async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        for (let round = 0; round < 6; round++) {
          const body = JSON.stringify(latest.current);
          const r = await apiFetch("/api/google/tasks/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body });
          const x = (await r.json()) as GTaskSyncResult & { error?: string };
          if (!r.ok) throw new Error(x.error);
          const sent = new Set(latest.current.removed);
          update((s) => {
            const map = { ...(s.gtasks ?? {}) };
            Object.assign(map, x.created);
            for (const id of x.gone) map[id] = "";
            const done = new Set(x.completedRemote);
            let tasks = s.work.tasks.map((tk) => (done.has(tk.id) && tk.status !== "fatta" ? completeTask(tk) : tk));
            const fresh = x.foreign.map((f) => {
              const tk = newTask({ title: f.title, note: f.notes, due: f.due });
              map[tk.id] = f.gid;
              return tk;
            });
            if (fresh.length) tasks = [...fresh, ...tasks];
            // tolte dall'hub e già cancellate su Google: via dalla mappa
            const ids = new Set(tasks.map((tk) => tk.id));
            for (const [id, gid] of Object.entries(map)) if (!ids.has(id) && (gid === "" || sent.has(gid))) delete map[id];
            return { ...s, gtasks: map, work: { ...s.work, tasks } };
          });
          if (!x.more) break;
          await new Promise((ok) => setTimeout(ok, 800));
        }
      } catch (e) {
        console.warn("Google Tasks:", (e as Error).message);
      } finally {
        busy.current = false;
      }
    }, 3000);
    return () => clearTimeout(t);
  }, [sig, tick, status?.connected, status?.tasks, session, update]);

  return null;
}
