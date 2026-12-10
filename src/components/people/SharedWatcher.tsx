"use client";

import { useEffect, useRef } from "react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { displayName } from "@/lib/games/useGame";
import type { HubState, Repeat, SharedItem } from "@/lib/types";

type Row = SharedItem & { updated_at?: string };

/** Ciò che questo utente condivide: eventi e attività con persone taggate. */
function outgoing(state: HubState, uid: string, name: string): Row[] {
  const rows: Row[] = [];
  for (const d of state.notifications.deadlines) {
    if (!d.people?.length) continue;
    rows.push({ id: `e-${uid.slice(0, 8)}-${d.id}`, owner: uid, owner_name: name, members: d.people, kind: "evento", title: d.title, date: d.date, time: d.time, repeat: d.repeat, note: d.note });
  }
  for (const t of state.work.tasks) {
    if (!t.people?.length || !t.due || t.status === "fatta") continue;
    rows.push({ id: `a-${uid.slice(0, 8)}-${t.id}`, owner: uid, owner_name: name, members: t.people, kind: "attivita", title: t.title, date: t.due, time: t.time, repeat: (t.repeat === "giornaliera" ? "no" : t.repeat) as Repeat, note: t.note });
  }
  return rows;
}

const sig = (r: Row) => JSON.stringify([r.members.slice().sort(), r.title, r.date, r.time, r.repeat, r.note, r.owner_name]);

/**
 * Sincronizza gli eventi condivisi: pubblica quelli in cui l'utente ha taggato qualcuno
 * e copia nello stato quelli in cui è stato taggato (così compaiono in calendario, Oggi e avvisi).
 */
export default function SharedWatcher() {
  const { state, update, ready, session } = useHub();
  const uid = session?.user.id;
  const name = displayName(state, session?.user.user_metadata);
  const published = useRef<Map<string, string> | null>(null);

  // pubblicazione (con un piccolo ritardo per raggruppare le modifiche)
  const rows = uid ? outgoing(state, uid, name) : [];
  const key = rows.map(sig).join("|") + rows.map((r) => r.id).join(",");
  useEffect(() => {
    const client = supabase;
    if (!client || !uid || !ready) return;
    const t = setTimeout(async () => {
      if (!published.current) {
        const { data } = await client.from("hub_shared").select("*").eq("owner", uid);
        published.current = new Map(((data ?? []) as Row[]).map((r) => [r.id, sig({ ...r, date: String(r.date).slice(0, 10) })]));
      }
      const now = new Map(rows.map((r) => [r.id, r]));
      const changed = rows.filter((r) => published.current!.get(r.id) !== sig(r));
      const removed = [...published.current.keys()].filter((id) => !now.has(id));
      if (changed.length) {
        const { error } = await client.from("hub_shared").upsert(changed.map((r) => ({ ...r, updated_at: new Date().toISOString() })));
        if (!error) changed.forEach((r) => published.current!.set(r.id, sig(r)));
      }
      if (removed.length) {
        const { error } = await client.from("hub_shared").delete().in("id", removed);
        if (!error) removed.forEach((id) => published.current!.delete(id));
      }
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rows dipende da key
  }, [key, uid, ready]);

  // ricezione: all'avvio e in tempo reale
  useEffect(() => {
    const client = supabase;
    if (!client || !uid || !ready) return;
    const refresh = async () => {
      const { data, error } = await client.from("hub_shared").select("id,owner,owner_name,members,kind,title,date,time,repeat,note").neq("owner", uid).contains("members", [uid]);
      if (error) return;
      const incoming = ((data ?? []) as SharedItem[]).map((r) => ({ ...r, date: String(r.date).slice(0, 10) }));
      update((s) => (JSON.stringify(s.shared.incoming) === JSON.stringify(incoming) ? s : { ...s, shared: { ...s.shared, incoming } }));
    };
    void refresh();
    const ch = client
      .channel("condivisi")
      .on("postgres_changes", { event: "*", schema: "public", table: "hub_shared" }, () => void refresh())
      .subscribe();
    const iv = setInterval(refresh, 5 * 60_000);
    return () => {
      clearInterval(iv);
      void client.removeChannel(ch);
    };
  }, [uid, ready, update]);

  return null;
}
