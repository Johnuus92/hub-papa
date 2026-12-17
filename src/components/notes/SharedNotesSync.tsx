"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { alertUser } from "@/lib/moments";
import { displayName } from "@/lib/games/useGame";
import { base, contentOf, mergeContent, NOTE_COLS, noteFromRow, sameContent, type NoteRow } from "@/lib/notes/shared";
import type { NoteDoc } from "@/lib/types";

const SEEN = "hub:note-condivise-viste";

/**
 * Tiene allineate le note condivise tra lo stato dell'hub e la tabella hub_notes:
 * scarica le modifiche degli altri (in tempo reale) e salva le proprie, unendole se nel frattempo
 * qualcun altro ha scritto. Avvisa quando qualcuno condivide una nota con te.
 */
export default function SharedNotesSync({ notesHref = (id: string) => `/note?id=${id}` }: { notesHref?: (id: string) => string }) {
  const { state, update, session, ready } = useHub();
  const router = useRouter();
  const uid = session?.user.id;
  const name = displayName(state, session?.user.user_metadata);
  const notesRef = useRef(state.work.notes);
  useEffect(() => {
    notesRef.current = state.work.notes;
  }, [state.work.notes]);
  const nameRef = useRef(name);
  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  // ——— arrivo di righe dal server
  const applyRef = useRef<(rows: NoteRow[], full: boolean) => void>(() => {});
  useEffect(() => {
    applyRef.current = (rows, full) => {
      if (!uid) return;
      let seen: string[] = [];
      try {
        seen = JSON.parse(localStorage.getItem(SEEN) ?? "[]") as string[];
      } catch {
        /* niente */
      }
      const fresh: NoteRow[] = [];
      update((s) => {
        let notes = [...s.work.notes];
        for (const r of rows) {
          const i = notes.findIndex((n) => n.shared === r.id);
          const local = i >= 0 ? notes[i] : undefined;
          const b = base.get(r.id);
          // ci sono modifiche mie non ancora salvate? allora il testo lo unisce il salvataggio
          const dirty = local && (b ? !sameContent(local, b) : !sameContent(local, r) && local.updatedAt > Date.parse(r.updated_at));
          if (!dirty || !b) base.set(r.id, { ...contentOf(r), rev: r.rev });
          const next: NoteDoc = dirty
            ? { ...local!, sharedOwner: r.owner, sharedMembers: r.members }
            : noteFromRow(r, uid, local);
          if (i >= 0) notes[i] = next;
          else {
            notes = [next, ...notes];
            if (r.owner !== uid && !seen.includes(r.id)) fresh.push(r);
          }
        }
        if (full) {
          // note non più visibili (eliminate o da cui sei stato tolto)
          const ids = new Set(rows.map((r) => r.id));
          notes = notes.filter((n) => !n.shared || ids.has(n.shared));
        }
        return { ...s, work: { ...s.work, notes } };
      });
      for (const r of fresh) {
        const href = notesHref(`s-${r.id}`);
        alertUser({ kind: "info", title: `${r.updated_name || "Qualcuno"} ha condiviso una nota con te`, body: r.title || "Nota senza titolo", href, tag: `nota:${r.id}`, onClick: () => router.push(href) });
      }
      if (fresh.length || full) {
        const all = [...new Set([...seen, ...rows.map((r) => r.id)])].slice(-500);
        localStorage.setItem(SEEN, JSON.stringify(all));
      }
    };
  }, [uid, update, router, notesHref]);

  useEffect(() => {
    const client = supabase;
    if (!client || !uid || !ready) return;
    let alive = true;
    const load = async () => {
      const { data, error } = await client.from("hub_notes").select(NOTE_COLS).order("updated_at", { ascending: false }).limit(300);
      if (!alive || error) return;
      applyRef.current((data ?? []) as NoteRow[], true);
    };
    void load();
    const ch = client
      .channel(`note-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "hub_notes" }, (p) => {
        if (p.eventType === "DELETE") {
          const id = (p.old as { id?: string }).id;
          if (!id) return;
          base.delete(id);
          update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.filter((n) => n.shared !== id) } }));
          return;
        }
        const r = p.new as NoteRow;
        if (r.owner === uid || r.members?.includes(uid)) applyRef.current([r], false);
        else void load(); // tolto dalla condivisione
      })
      .subscribe();
    const onVis = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVis);
    const t = setInterval(load, 120_000);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      void client.removeChannel(ch);
    };
  }, [uid, ready, update]);

  // ——— salvataggio delle mie modifiche (dopo una breve pausa nella scrittura)
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const saving = useRef(new Set<string>());
  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const save = async (rowId: string): Promise<void> => {
      if (saving.current.has(rowId)) return;
      const note = notesRef.current.find((n) => n.shared === rowId);
      const b = base.get(rowId);
      if (!note || !b || sameContent(note, b)) return;
      saving.current.add(rowId);
      try {
        const mine = contentOf(note);
        const { data } = await client
          .from("hub_notes")
          .update({ ...mine, rev: b.rev + 1, updated_name: nameRef.current })
          .eq("id", rowId)
          .eq("rev", b.rev)
          .select(NOTE_COLS);
        const row = (data ?? [])[0] as NoteRow | undefined;
        if (row) {
          base.set(rowId, { ...mine, rev: row.rev });
          return;
        }
        // qualcun altro ha salvato nel frattempo: unisco le due versioni e riprovo
        const { data: cur } = await client.from("hub_notes").select(NOTE_COLS).eq("id", rowId).maybeSingle<NoteRow>();
        if (!cur) return;
        const latest = notesRef.current.find((n) => n.shared === rowId);
        const merged = mergeContent(b, latest ? contentOf(latest) : mine, contentOf(cur));
        base.set(rowId, { ...contentOf(cur), rev: cur.rev });
        update((s) => ({
          ...s,
          work: { ...s.work, notes: s.work.notes.map((n) => (n.shared === rowId ? { ...n, ...merged, sharedBy: cur.updated_by !== uid ? cur.updated_name : n.sharedBy, updatedAt: Date.now() } : n)) },
        }));
      } finally {
        saving.current.delete(rowId);
      }
      // se intanto ho scritto ancora, un altro giro
      const again = notesRef.current.find((n) => n.shared === rowId);
      const nb = base.get(rowId);
      if (again && nb && !sameContent(again, nb)) setTimeout(() => void save(rowId), 300);
    };
    for (const n of state.work.notes) {
      if (!n.shared) continue;
      const b = base.get(n.shared);
      if (!b || sameContent(n, b)) continue;
      const id = n.shared;
      clearTimeout(timers.current.get(id));
      timers.current.set(id, setTimeout(() => void save(id), 700));
    }
  }, [state.work.notes, uid, update]);

  return null;
}
