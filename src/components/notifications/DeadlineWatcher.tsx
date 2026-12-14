"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { agenda, isDue } from "@/lib/agenda";
import { formatEur } from "@/lib/budget";
import { alertUser } from "@/lib/moments";

/** Avvisa con una notifica del browser quando una scadenza entra nella sua finestra di avviso. */
export default function DeadlineWatcher() {
  const { state, update } = useHub();
  const router = useRouter();
  const ref = useRef(state);
  useEffect(() => {
    ref.current = state;
  }, [state]);

  useEffect(() => {
    function check() {
      const s = ref.current;
      const now = new Date();
      const notified = new Set(s.notifications.notified);
      const due = agenda(s, new Date(now.getTime() - 3 * 86400000), new Date(now.getTime() + 15 * 86400000)).filter(
        (i) =>
          isDue(i, now) &&
          !notified.has(i.key) &&
          !((i.holiday || i.sport) && i.date < now.toLocaleDateString("en-CA")) &&
          !s.notifications.dismissed.includes(i.key) &&
          // attività con orario: avviso all'ora indicata
          !(i.key.startsWith("t:") && i.time && !i.remindDays && new Date(new Date(`${i.date}T${i.time}`).getTime() - (i.remindMin ?? 0) * 60000) > now),
      );
      if (due.length === 0) return;
      for (const i of due.slice(0, 5)) {
        const amount = i.amount != null ? ` · ${i.sign < 0 ? "−" : "+"}${formatEur(i.amount)}` : "";
        alertUser({
          kind: "evento",
          title: i.title,
          body: `${new Date(i.date + "T12:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}${i.time ? " · " + i.time : ""}${amount}${i.location ? ` · ${i.location}` : ""}`,
          tag: i.key,
          href: "/notifiche",
          onClick: () => router.push("/notifiche"),
        });
      }
      update((st) => ({ ...st, notifications: { ...st.notifications, notified: [...st.notifications.notified, ...due.map((d) => d.key)].slice(-2000) } }));
    }
    const first = setTimeout(check, 5000);
    const t = setInterval(check, 60 * 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [update, router]);

  return null;
}
