"use client";

import { useSyncExternalStore } from "react";

export interface ChatMessage {
  id: number;
  room: string;
  user_id: string;
  name: string;
  body: string;
  created_at: string;
}
export interface Profile {
  user_id: string;
  name: string;
  avatar_url: string | null;
}

export const GROUP_ROOM = "tutti";
export const dmRoom = (a: string, b: string) => `dm:${[a, b].sort().join(":")}`;
export const dmPeer = (room: string, me: string) => room.slice(3).split(":").find((x) => x !== me) ?? "";

/** Numeri WhatsApp: solo cifre, con prefisso (se manca si assume l'Italia). */
export function waNumber(phone: string) {
  let d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.length <= 10) d = "39" + d;
  return d;
}
export const waLink = (phone: string, text = "") => `https://wa.me/${waNumber(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

// messaggi non letti per stanza, condivisi tra la barra laterale e la pagina Chat
let unread: Record<string, number> = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export const unreadStore = {
  add(room: string, n = 1) {
    unread = { ...unread, [room]: (unread[room] ?? 0) + n };
    emit();
  },
  /** Vero dopo il primo conteggio dal server (prima i non letti non sono ancora noti). */
  loaded: false,
  set(all: Record<string, number>) {
    unreadStore.loaded = true;
    unread = all;
    emit();
  },
  clear(room: string) {
    if (!unread[room]) return;
    const { [room]: _, ...rest } = unread;
    void _;
    unread = rest;
    emit();
  },
};
const EMPTY = {};
export function useUnread(): Record<string, number> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => unread,
    () => EMPTY,
  );
}
export const totalUnread = (u: Record<string, number>) => Object.values(u).reduce((a, b) => a + b, 0);
