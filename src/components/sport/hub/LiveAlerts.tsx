"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { dayEvents } from "@/lib/sportdata";
import type { Ev } from "@/lib/sportdata/model";
import { matchHref } from "@/lib/sportdata/links";

/**
 * Campanelle: mentre l'hub è aperto controlla ogni minuto le partite seguite
 * (singole partite, squadre, competizioni) e avvisa: 15 minuti prima, inizio, gol (calcio), risultato finale.
 */
export default function LiveAlerts() {
  const { state, update } = useHub();
  const router = useRouter();
  const ref = useRef(state);
  const seen = useRef(new Map<string, { state: Ev["state"]; score: string }>());
  useEffect(() => {
    ref.current = state;
  }, [state]);
  const has = (state.sport.bells ?? []).length > 0;

  useEffect(() => {
    if (!has) return;
    const run = async () => {
      const s = ref.current;
      const bells = s.sport.bells ?? [];
      if (!bells.length || !("Notification" in window) || Notification.permission !== "granted") return;
      const ids = new Set(bells.map((b) => b.id));
      const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
      const sports = [...new Set(bells.map((b) => b.sport))];
      const lists = await Promise.all(sports.map((sp) => dayEvents(sp, today).then((r) => r.events).catch(() => [] as Ev[])));
      const followed = lists.flat().filter((e) => ids.has(e.id) || ids.has(e.home.id) || ids.has(e.away.id) || ids.has(e.comp.id));
      const notified = new Set(s.notifications.notified);
      const fresh: string[] = [];
      const done: string[] = [];
      const say = (key: string, title: string, body: string, e: Ev) => {
        if (notified.has(key)) return;
        fresh.push(key);
        const n = new Notification(title, { body, tag: key });
        n.onclick = () => {
          window.focus();
          router.push(matchHref(e.id));
        };
      };
      const now = Date.now();
      for (const e of followed) {
        const score = `${e.home.score ?? ""}-${e.away.score ?? ""}`;
        const prev = seen.current.get(e.id);
        const name = `${e.home.name} – ${e.away.name}`;
        const t = new Date(e.date).getTime();
        if (e.state === "pre" && t > now && t - now <= 15 * 60 * 1000) say(`spb-pre:${e.id}`, `Tra poco: ${name}`, `${e.comp.name} · alle ${e.status}`, e);
        if (prev) {
          if (prev.state === "pre" && e.state === "in") say(`spb-start:${e.id}`, `Iniziata: ${name}`, e.comp.name, e);
          if (e.state === "in" && prev.score !== score && e.sport === "calcio" && score !== "-")
            say(`spb-gol:${e.id}:${score}`, `Gol! ${e.home.name} ${e.home.score} - ${e.away.score} ${e.away.name}`, `${e.status} · ${e.comp.name}`, e);
          if (prev.state !== "post" && e.state === "post") {
            say(`spb-end:${e.id}`, `${e.status}: ${e.home.name} ${e.home.score ?? ""} - ${e.away.score ?? ""} ${e.away.name}`, e.comp.name, e);
            done.push(e.id);
          }
        }
        seen.current.set(e.id, { state: e.state, score });
      }
      if (fresh.length || done.length)
        update((st) => ({
          ...st,
          notifications: { ...st.notifications, notified: [...st.notifications.notified, ...fresh].slice(-2000) },
          // la campanella di una singola partita si spegne a fine partita
          sport: { ...st.sport, bells: (st.sport.bells ?? []).filter((b) => !(b.kind === "match" && done.includes(b.id))) },
        }));
    };
    const first = setTimeout(run, 4000);
    const t = setInterval(run, 60 * 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [has, update, router]);

  return null;
}
