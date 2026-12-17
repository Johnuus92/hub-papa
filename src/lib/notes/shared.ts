"use client";

import { diff3Merge } from "node-diff3";
import { supabase } from "@/lib/supabase";
import type { HubState, NoteDoc } from "@/lib/types";

/**
 * Note condivise: il contenuto (titolo, icona, etichette, testo) vive nella tabella hub_notes;
 * nello stato dell'hub di ognuno resta una copia della nota (con cartella, fissata, giorno collegato
 * che restano personali). SharedNotesSync tiene allineate le due cose in tempo reale.
 */
export interface NoteRow {
  id: string;
  owner: string;
  members: string[];
  title: string;
  icon: string;
  tags: string[];
  body: string;
  rev: number;
  updated_by: string | null;
  updated_name: string;
  updated_at: string;
  created_at: string;
}
export const NOTE_COLS = "id,owner,members,title,icon,tags,body,rev,updated_by,updated_name,updated_at,created_at";

export interface Content {
  title: string;
  icon: string;
  tags: string[];
  body: string;
}
export const contentOf = (n: Content): Content => ({ title: n.title, icon: n.icon, tags: [...n.tags], body: n.body });
export const sameContent = (a: Content, b: Content) => a.title === b.title && a.icon === b.icon && a.body === b.body && a.tags.join("\u0001") === b.tags.join("\u0001");

/** Ultima versione vista sul server per ogni nota condivisa: serve a capire chi ha cambiato cosa. */
export const base = new Map<string, Content & { rev: number }>();

/** Unione a tre vie per righe: le modifiche di tutti e due restano; se toccano la stessa riga, restano tutte e due le versioni. */
export function mergeText(o: string, mine: string, theirs: string) {
  if (mine === theirs || theirs === o) return mine;
  if (mine === o) return theirs;
  const out: string[] = [];
  for (const r of diff3Merge(mine.split("\n"), o.split("\n"), theirs.split("\n"))) {
    if (r.ok) out.push(...r.ok);
    else if (r.conflict) {
      // le righe che l'altro ha lasciato com'erano non tornano (le ho cambiate o tolte io)
      const a = r.conflict.a;
      const orig = r.conflict.o ?? [];
      const b = r.conflict.b.filter((x) => !a.includes(x) && !orig.includes(x));
      out.push(...a, ...b);
    }
  }
  return out.join("\n");
}

export function mergeContent(o: Content, mine: Content, theirs: Content): Content {
  const pick = <T,>(k: (c: Content) => T, eq: (x: T, y: T) => boolean) => (eq(k(mine), k(o)) ? k(theirs) : k(mine));
  return {
    title: pick((c) => c.title, (x, y) => x === y),
    icon: pick((c) => c.icon, (x, y) => x === y),
    tags: pick((c) => c.tags.join("\u0001"), (x, y) => x === y).split("\u0001").filter(Boolean),
    body: mergeText(o.body, mine.body, theirs.body),
  };
}

export function noteFromRow(r: NoteRow, uid: string, local?: NoteDoc): NoteDoc {
  return {
    id: local?.id ?? `s-${r.id}`,
    folder: local?.folder ?? "",
    date: local?.date ?? null,
    assetId: local?.assetId ?? null,
    pinned: local?.pinned ?? false,
    createdAt: local?.createdAt ?? Date.parse(r.created_at),
    ...contentOf(r),
    updatedAt: Math.max(Date.parse(r.updated_at), local && sameContent(local, r) ? local.updatedAt : 0),
    shared: r.id,
    sharedOwner: r.owner,
    sharedMembers: r.members,
    sharedBy: r.updated_by && r.updated_by !== uid ? r.updated_name || undefined : undefined,
  };
}

/** Condivide una nota (la prima volta la porta su Supabase) o cambia con chi è condivisa. */
export async function shareNote(note: NoteDoc, members: string[], name: string, update: (f: (s: HubState) => HubState) => void) {
  if (!supabase) throw new Error("Per condividere serve l'accesso all'hub");
  if (note.shared) {
    const { error } = await supabase.from("hub_notes").update({ members }).eq("id", note.shared);
    if (error) throw new Error(error.message);
    update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.map((n) => (n.id === note.id ? { ...n, sharedMembers: members } : n)) } }));
    return;
  }
  const { data, error } = await supabase.from("hub_notes").insert({ members, ...contentOf(note), updated_name: name }).select(NOTE_COLS).single<NoteRow>();
  if (error || !data) throw new Error(error?.message ?? "Nota non condivisa");
  base.set(data.id, { ...contentOf(data), rev: data.rev });
  update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.map((n) => (n.id === note.id ? { ...n, shared: data.id, sharedOwner: data.owner, sharedMembers: data.members } : n)) } }));
}

/** Smette di condividere: la nota resta solo a chi l'ha creata. */
export async function unshareNote(note: NoteDoc, update: (f: (s: HubState) => HubState) => void) {
  if (!supabase || !note.shared) return;
  const { error } = await supabase.from("hub_notes").delete().eq("id", note.shared);
  if (error) throw new Error(error.message);
  base.delete(note.shared);
  update((s) => ({
    ...s,
    work: { ...s.work, notes: s.work.notes.map((n) => (n.id === note.id ? { ...n, shared: null, sharedOwner: undefined, sharedMembers: undefined, sharedBy: undefined } : n)) },
  }));
}

/** Elimina una nota: se è condivisa, chi l'ha creata la elimina per tutti, gli altri ne escono. */
export async function deleteNote(note: NoteDoc, uid: string | undefined, update: (f: (s: HubState) => HubState) => void) {
  if (note.shared && supabase) {
    const mine = note.sharedOwner === uid;
    const r = mine ? await supabase.from("hub_notes").delete().eq("id", note.shared) : await supabase.rpc("hub_note_leave", { p_note: note.shared });
    if (r.error) throw new Error(r.error.message);
    base.delete(note.shared);
  }
  update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.filter((n) => n.id !== note.id) } }));
}
