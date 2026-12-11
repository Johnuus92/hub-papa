"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { tvFor, upcoming } from "@/lib/sport";
import { fetchFixtures } from "./useSport";
import LiveAlerts from "./hub/LiveAlerts";

/** Aggiorna le partite ogni 3 ore e avvisa 30 minuti prima dell'inizio (se scelto). */
export default function SportWatcher() {
  const { state, update } = useHub();
  const router = useRouter();
  const ref = useRef(state);
  useEffect(() => {
    ref.current = state;
  }, [state]);
  const sig = JSON.stringify([state.sport.teams.map((t) => t.key), state.sport.f1]);

  // aggiornamento automatico
  useEffect(() => {
    const s = ref.current.sport;
    if (!s.teams.length && !s.f1) return;
    const run = async () => {
      const cur = ref.current.sport;
      if (Date.now() - cur.fetchedAt < 3 * 3600 * 1000 && cur.fixtures.length) return;
      const { list } = await fetchFixtures(cur.teams, cur.f1);
      if (!list.length) return;
      update((st) => ({ ...st, sport: { ...st.sport, fixtures: list, fetchedAt: Date.now() } }));
    };
    const first = setTimeout(run, 3000);
    const t = setInterval(run, 30 * 60 * 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [sig, update]);

  // avviso 30 minuti prima
  useEffect(() => {
    const check = () => {
      const s = ref.current;
      if (s.sport.remind !== "prima" || !("Notification" in window) || Notification.permission !== "granted") return;
      const now = Date.now();
      const notified = new Set(s.notifications.notified);
      const soon = upcoming(s, now).filter((f) => {
        const t = new Date(f.date).getTime();
        return t > now && t - now <= 30 * 60 * 1000 && !notified.has(`sp-pre:${f.id}`);
      });
      if (!soon.length) return;
      for (const f of soon) {
        const at = new Date(f.date).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
        const n = new Notification(`Tra poco: ${f.title}`, { body: `Alle ${at} · ${f.competition}${tvFor(s, f.league) ? ` · ${tvFor(s, f.league)}` : ""}`, tag: `sp-pre:${f.id}` });
        n.onclick = () => {
          window.focus();
          router.push("/sport");
        };
      }
      update((st) => ({ ...st, notifications: { ...st.notifications, notified: [...st.notifications.notified, ...soon.map((f) => `sp-pre:${f.id}`)].slice(-2000) } }));
    };
    const t = setInterval(check, 60 * 1000);
    return () => clearInterval(t);
  }, [update, router]);

  return <LiveAlerts />;
}
