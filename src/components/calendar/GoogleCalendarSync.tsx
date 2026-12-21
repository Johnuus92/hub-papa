"use client";

import { useEffect, useMemo, useState } from "react";
import { useHub } from "@/lib/store";
import { agenda } from "@/lib/agenda";
import { jobAgenda } from "@/lib/job";
import { apiFetch } from "@/lib/apiFetch";
import { useGoogleStatus } from "@/lib/google-client";
import { formatEur } from "@/lib/budget";
import type { HubState } from "@/lib/types";

/** Eventi dell'hub da copiare sui calendari esterni (Google, iCloud). */
export function buildSyncItems(state: HubState, day: string, opts: { tasks?: boolean } = {}) {
    const now = new Date(day + "T12:00:00").getTime();
    // le partite restano solo nell'agenda dell'hub: sul calendario personale ci sono già (richiesta di Pierluigi);
    // quelle copiate in passato spariscono alla prossima sincronizzazione, perché non sono più nell'elenco
    // i giorni successivi di un evento lungo non si copiano: l'evento su Google ha già la sua data di fine
    // le attività (t:) non vanno nel calendario: su Google finiscono in Google Tasks, su Apple in Promemoria (Comando);
    // solo se Google non ha ancora il permesso per Tasks restano nel calendario Google, per non perderle
    return agenda(state, new Date(now - 30 * 86400000), new Date(now + 365 * 86400000)).filter((i) => !i.key.startsWith("m:") && !i.holiday && !i.sport && (opts.tasks || !i.key.startsWith("t:"))).map((i) => ({
      key: i.key,
      title: `${i.title}${i.amount != null ? ` (${i.sign < 0 ? "−" : i.sign > 0 ? "+" : ""}${formatEur(i.amount)})` : ""}`,
      date: i.date,
      time: i.time,
      description: [i.note, i.done ? "Fatto" : ""].filter(Boolean).join(" · "),
      ...(i.endTime ? { endTime: i.endTime } : {}),
      ...(i.endDate ? { endDate: i.endDate } : {}),
      ...(i.location ? { location: i.location } : {}),
    })).concat(
      // lavoro: ferie e permessi sempre, i turni solo se richiesto
      jobAgenda(state.job, new Date(now - 30 * 86400000).toLocaleDateString("en-CA"), new Date(now + 365 * 86400000).toLocaleDateString("en-CA"), { forSync: true }).map((j) => ({
        key: j.key,
        title: j.title,
        date: j.date,
        time: j.time,
        description: j.note,
        ...(j.endTime ? { endTime: j.endTime } : {}),
        ...(j.location ? { location: j.location } : {}),
      })),
    );
}

type SyncState = { at: number | null; status: "idle" | "sync" | "ok" | "errore"; message: string };
let syncState: SyncState = { at: null, status: "idle", message: "" };
const subs = new Set<(s: SyncState) => void>();
const set = (s: Partial<SyncState>) => {
  syncState = { ...syncState, ...s };
  subs.forEach((f) => f(syncState));
};
let forceTick = 0;
const forceSubs = new Set<(n: number) => void>();

export function useCalendarSync() {
  const [s, setS] = useState(syncState);
  useEffect(() => {
    subs.add(setS);
    return () => {
      subs.delete(setS);
    };
  }, []);
  return { ...s, syncNow: () => forceSubs.forEach((f) => f(++forceTick)) };
}

/** Tiene allineato il calendario Google "Hub personale" con scadenze, cedole e promemoria dell'hub. */
export default function GoogleCalendarSync() {
  const { state, session } = useHub();
  const { status } = useGoogleStatus();
  const [force, setForce] = useState(0);
  useEffect(() => {
    forceSubs.add(setForce);
    return () => {
      forceSubs.delete(setForce);
    };
  }, []);

  const day = new Date().toISOString().slice(0, 10);
  // finché Google non ha il permesso per Tasks, le attività restano nel calendario
  const keepTasks = !!status && !status.tasks;
  const items = useMemo(() => buildSyncItems(state, day, { tasks: keepTasks }), [state, day, keepTasks]);
  const sig = useMemo(() => JSON.stringify(items), [items]);

  useEffect(() => {
    if (!status?.connected || !session) return;
    // «v2» e il giorno nella firma: almeno una volta al giorno si riallinea comunque col server, così ciò che
    // non deve stare sul calendario esterno (per esempio le partite mandate da una scheda vecchia) viene tolto
    const storeKey = `hub-gcal-sig:v2:${session.user.id}`;
    const stamp = `${day}|${sig}`;
    if (force === 0 && localStorage.getItem(storeKey) === stamp) return;
    const t = setTimeout(async () => {
      set({ status: "sync", message: "" });
      try {
        // il server lavora a blocchi: si ripete finché ha finito (al massimo 8 giri)
        const d = { created: 0, updated: 0, removed: 0 };
        let more = true;
        for (let round = 0; round < 8; round++) {
          const r = await apiFetch("/api/google/calendar/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: sig === "[]" ? '{"items":[]}' : JSON.stringify({ items }) });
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
    }, force ? 0 : 4000);
    return () => clearTimeout(t);
  }, [sig, day, items, status?.connected, session, force]);

  return null;
}
