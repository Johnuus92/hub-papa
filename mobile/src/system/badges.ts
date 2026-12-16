"use client";

import { useNotifications } from "@/components/notifications/useNotifications";
import { totalUnread, useUnread } from "@/lib/chat";
import { loadTabs } from "@m/nav/routes";

/** Numeri rossi sulle schede: notifiche e chat non lette (come nel menu dell'app web). */
export function useBadges() {
  const { count } = useNotifications();
  const chat = totalUnread(useUnread());
  const tabs = typeof window === "undefined" ? [] : loadTabs();
  const altro = (tabs.includes("/notifiche") ? 0 : count) + (tabs.includes("/chat") ? 0 : chat);
  return { notifiche: count, chat, altro };
}
