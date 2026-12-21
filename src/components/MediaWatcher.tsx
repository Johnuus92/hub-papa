"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { getJson } from "@/lib/fetcher";
import type { Feed } from "@/lib/feed-types";
import { alertUser } from "@/lib/moments";

const EVERY = 20 * 60 * 1000;

/** Controlla periodicamente i podcast e avvisa con una notifica del browser quando esce qualcosa di nuovo. */
export default function MediaWatcher() {
  const { state, update } = useHub();
  const router = useRouter();
  const ref = useRef(state.media);
  useEffect(() => {
    ref.current = state.media;
  }, [state.media]);

  useEffect(() => {
    async function check() {
      const m = ref.current;
      // con tante iscrizioni i controlli pesano: si fanno solo se le notifiche sono attive
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      // i nuovi video non si notificano (richiesta di Pierluigi): si vedono con l'etichetta «NUOVO» in Video
      if (m.podcasts.length === 0) return;
      const since = m.notifiedUntil || Date.now() - 6 * 3600 * 1000;
      const fresh: { title: string; body: string }[] = [];

      await Promise.all([
        ...m.podcasts.map(async (p) => {
          try {
            const f = await getJson<Feed>(`/api/feed?url=${encodeURIComponent(p.feedUrl)}`, true);
            for (const i of f.items) if (i.date && new Date(i.date).getTime() > since) fresh.push({ title: `Nuova puntata: ${p.title}`, body: i.title });
          } catch { /* ignora */ }
        }),
      ]);

      for (const n of fresh.slice(0, 5)) {
        const href = "/ascolta";
        alertUser({ kind: "media", title: n.title, body: n.body, tag: n.body, href, onClick: () => router.push(href) });
      }
      update((s) => ({ ...s, media: { ...s.media, notifiedUntil: Date.now() } }));
    }

    const first = setTimeout(check, 15_000);
    const timer = setInterval(check, EVERY);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [update, router]);

  return null;
}
