"use client";

import { useEffect } from "react";
import { useHub } from "@/lib/store";
import { unreadStore, useUnread } from "@/lib/chat";

/**
 * Le notifiche già lette o nascoste su un altro dispositivo spariscono anche dal Centro Notifiche dell'iPhone
 * (quando l'app viene aperta): scadenze nascoste e messaggi della chat già letti.
 */
export default function StaleNotifications() {
  const { state } = useHub();
  const dismissed = state.notifications.dismissed;
  const unread = useUnread();
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const gone = new Set(dismissed);
    void navigator.serviceWorker.getRegistration().then(async (reg) => {
      if (!reg?.getNotifications) return;
      for (const n of await reg.getNotifications()) {
        const t = n.tag || "";
        if (gone.has(t) || gone.has(t.replace(/:(m|g|15)$/, ""))) n.close();
        else if (t.startsWith("ch:") && unreadStore.loaded) {
          const url = (n.data as { url?: string } | null)?.url ?? "";
          const room = new URL(url, location.origin).searchParams.get("r");
          if (room && !unread[room]) n.close();
        }
      }
    }).catch(() => {});
  }, [dismissed, unread]);
  return null;
}
