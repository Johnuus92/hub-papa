"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { getJson } from "@/lib/fetcher";
import type { Feed, Video } from "@/lib/feed-types";

const EVERY = 20 * 60 * 1000;

/** Controlla periodicamente canali e podcast e avvisa con una notifica del browser quando esce qualcosa di nuovo. */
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
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      if (m.channels.length + m.podcasts.length === 0) return;
      const since = m.notifiedUntil || Date.now() - 6 * 3600 * 1000;
      const fresh: { title: string; body: string }[] = [];

      await Promise.all([
        ...m.channels.map(async (c) => {
          try {
            const vs = await getJson<Video[]>(`/api/youtube/videos?channelId=${c.channelId}`, true);
            for (const v of vs) if (v.date && new Date(v.date).getTime() > since) fresh.push({ title: `Nuovo video: ${c.title}`, body: v.title });
          } catch { /* ignora */ }
        }),
        ...m.podcasts.map(async (p) => {
          try {
            const f = await getJson<Feed>(`/api/feed?url=${encodeURIComponent(p.feedUrl)}`, true);
            for (const i of f.items) if (i.date && new Date(i.date).getTime() > since) fresh.push({ title: `Nuova puntata: ${p.title}`, body: i.title });
          } catch { /* ignora */ }
        }),
      ]);

      for (const n of fresh.slice(0, 5)) {
        const notif = new Notification(n.title, { body: n.body, tag: n.body });
        notif.onclick = () => {
          window.focus();
          router.push(n.title.startsWith("Nuovo video") ? "/video" : "/ascolta");
        };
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
