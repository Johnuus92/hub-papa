"use client";

import { useEffect, useState } from "react";
import { LogOut, Users, UserX } from "lucide-react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { personName, useProfiles } from "@/lib/people";
import { displayName } from "@/lib/games/useGame";
import { deleteNote, shareNote, unshareNote } from "@/lib/notes/shared";
import PeoplePicker from "@/components/people/PeoplePicker";
import type { NoteDoc } from "@/lib/types";

/** Con chi è condivisa la nota: chi l'ha creata sceglie le persone, gli altri possono uscirne. */
export function NoteSharePanel({ note, onLeft }: { note: NoteDoc; onLeft?: () => void }) {
  const { state, update, session } = useHub();
  const uid = session?.user.id;
  const { profiles } = useProfiles(true);
  const [pick, setPick] = useState<string[]>(note.sharedMembers ?? []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const name = displayName(state, session?.user.user_metadata);

  if (!supabase || !uid) return <p className="text-[0.9em] text-muted">Per condividere le note serve l&apos;accesso all&apos;hub.</p>;
  const mine = !note.shared || note.sharedOwner === uid;
  const run = async (f: () => Promise<void>, ok = "") => {
    setBusy(true);
    setMsg("");
    try {
      await f();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg(`Non riuscito: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  if (!mine)
    return (
      <div className="flex flex-col gap-2 text-[0.95em]">
        <p>
          Nota di <b>{personName(profiles, note.sharedOwner ?? "")}</b>, condivisa con te
          {note.sharedMembers && note.sharedMembers.length > 1 && ` e con ${note.sharedMembers.filter((x) => x !== uid).map((x) => personName(profiles, x)).join(", ")}`}.
          Puoi scriverci: le modifiche le vedono tutti subito.
        </p>
        <button className="btn self-start" disabled={busy} onClick={() => confirm("Uscire dalla nota? Non la vedrai più.") && run(async () => { await deleteNote(note, uid, update); onLeft?.(); })}>
          <LogOut size={16} /> Esci dalla nota
        </button>
        {msg && <p className="text-[0.85em] text-critical">{msg}</p>}
      </div>
    );

  return (
    <div className="flex flex-col gap-2 text-[0.95em]">
      <p className="text-muted">Le persone scelte vedono la nota e possono modificarla insieme a te, in tempo reale.</p>
      <PeoplePicker
        value={pick}
        onChange={(m) => {
          setPick(m);
          if (note.shared && m.length) void run(() => shareNote(note, m, name, update));
        }}
        label="Condividi con"
      />
      <div className="flex flex-wrap gap-2">
        {!note.shared && (
          <button className="btn btn-primary" disabled={busy || !pick.length} onClick={() => run(() => shareNote(note, pick, name, update), "Condivisa! Le persone scelte la trovano nelle loro note.")}>
            <Users size={16} /> Condividi
          </button>
        )}
        {note.shared && (
          <button className="btn" disabled={busy} onClick={() => confirm("Smettere di condividere? Gli altri non la vedranno più; a te resta.") && run(async () => { await unshareNote(note, update); setPick([]); })}>
            <UserX size={16} /> Smetti di condividere
          </button>
        )}
      </div>
      {msg && <p className="text-[0.85em] text-muted">{msg}</p>}
    </div>
  );
}

/** Chi ha la nota aperta in questo momento (presenza in tempo reale). */
export function NotePresence({ rowId }: { rowId: string }) {
  const { state, session } = useHub();
  const uid = session?.user.id;
  const name = displayName(state, session?.user.user_metadata);
  const [others, setOthers] = useState<{ id: string; name: string; typingAt: number }[]>([]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const ch = client.channel(`nota-aperta-${rowId}`, { config: { presence: { key: uid } } });
    ch.on("presence", { event: "sync" }, () => {
      const st = ch.presenceState<{ name: string; typing?: number }>();
      setOthers(
        Object.entries(st)
          .filter(([k]) => k !== uid)
          .map(([k, v]) => ({ id: k, name: v[0]?.name ?? "Qualcuno", typingAt: v[0]?.typing ?? 0 })),
      );
    }).subscribe((s) => {
      if (s === "SUBSCRIBED") void ch.track({ name });
    });
    // «sta scrivendo»: segnale leggero mentre si digita
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.target as HTMLElement)?.closest?.("[data-note-editor]")) return;
      if (Date.now() - last < 1500) return;
      last = Date.now();
      void ch.track({ name, typing: last });
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      void client.removeChannel(ch);
    };
  }, [rowId, uid, name]);

  if (!others.length) return null;
  const typing = others.some((o) => now - o.typingAt < 4000);
  return (
    <span className="flex items-center gap-1.5 text-primary" aria-live="polite">
      <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-primary" /></span>
      {others.map((o) => o.name).join(", ")} {typing ? (others.length > 1 ? "stanno scrivendo" : "sta scrivendo") : others.length > 1 ? "sono qui" : "è qui"}
    </span>
  );
}
