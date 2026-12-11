"use client";

import { Bell, BellRing, Star } from "lucide-react";
import { useHub } from "@/lib/store";
import { hasBell, isFav, toggleBell, toggleFav } from "@/lib/sportdata/favs";
import type { SportFav } from "@/lib/types";

/** Stella: aggiunge squadra o competizione ai preferiti. */
export function FavStar({ f, size = 18 }: { f: SportFav; size?: number }) {
  const { state, update } = useHub();
  const on = isFav(state, f.id);
  return (
    <button
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-hover ${on ? "text-amber-500" : "text-muted"}`}
      aria-label={on ? `Togli ${f.name} dai preferiti` : `Aggiungi ${f.name} ai preferiti`}
      aria-pressed={on}
      title={on ? "Nei preferiti" : "Aggiungi ai preferiti"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        update((s) => toggleFav(s, f));
      }}
    >
      <Star size={size} fill={on ? "currentColor" : "none"} />
    </button>
  );
}

/** Campanella: notifiche per una partita (inizio, gol, fine), una squadra o una competizione. */
export function NotifyBell({ f, size = 17 }: { f: SportFav; size?: number }) {
  const { state, update } = useHub();
  const on = hasBell(state, f.id);
  const what = f.kind === "match" ? "questa partita" : `le partite di ${f.name}`;
  return (
    <button
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-hover ${on ? "text-primary" : "text-muted"}`}
      aria-label={on ? `Disattiva le notifiche per ${what}` : `Attiva le notifiche per ${what}`}
      aria-pressed={on}
      title={on ? "Notifiche attive: inizio, gol e risultato finale" : "Avvisami: inizio, gol e risultato finale"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!on && "Notification" in window && Notification.permission === "default") void Notification.requestPermission();
        update((s) => toggleBell(s, f));
      }}
    >
      {on ? <BellRing size={size} /> : <Bell size={size} />}
    </button>
  );
}
