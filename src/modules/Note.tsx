"use client";

import Link from "next/link";
import { useHub } from "@/lib/store";

/** Riquadro: note fissate e recenti. */
export default function Note() {
  const { state } = useHub();
  const list = [...state.work.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt).slice(0, 6);
  return (
    <div className="flex flex-col gap-1">
      {list.length === 0 && <p className="text-muted">Nessuna nota. Premi Ctrl+K e scrivi «nota …» per crearne una.</p>}
      {list.map((n) => (
        <Link key={n.id} href={`/note?id=${n.id}`} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-hover">
          <span aria-hidden>{n.icon}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{n.title}</span>
          <span className="text-[0.8em] text-muted">{new Date(n.updatedAt).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</span>
        </Link>
      ))}
      <Link href="/note" className="btn mt-1 self-start">Tutte le note</Link>
    </div>
  );
}
