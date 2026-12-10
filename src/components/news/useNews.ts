"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useHub } from "@/lib/store";
import { useMultiJson } from "@/lib/fetcher";
import { score } from "@/lib/interests";
import { useTranslations } from "@/lib/translations";
import type { Feed, FeedItem } from "@/lib/feed-types";
import type { NewsSource } from "@/lib/types";

export interface NewsEntry extends FeedItem {
  key: string;
  source: NewsSource;
  score: number;
  tTitle: string; // titolo tradotto (o originale)
  tSummary: string;
  translated: boolean;
}

export function useNews(refresh = 0) {
  const { state } = useHub();
  const { sources } = state.news;
  const auto = useAutoRefresh(state.settings.newsRefreshMin || 5);
  const entries = useMemo(() => sources.map((s) => ({ key: s.id, url: `/api/feed?url=${encodeURIComponent(s.feedUrl)}` })), [sources]);
  const { results, errors, loading, updatedAt } = useMultiJson<Feed>(entries, refresh + auto);

  const raw = useMemo(() => {
    const hidden = new Set(state.news.hidden);
    const out: Omit<NewsEntry, "tTitle" | "tSummary" | "translated">[] = [];
    for (const s of sources) {
      for (const it of results[s.id]?.items ?? []) {
        const key = `${s.id}:${it.id}`;
        if (hidden.has(key)) continue;
        out.push({ ...it, key, source: s, score: score(state.interests, s.id, it.title, it.date) });
      }
    }
    return out;
  }, [sources, results, state.news.hidden, state.interests]);

  const toTranslate = useMemo(
    () => raw.filter((r) => r.source.translate).slice(0, 150).flatMap((r) => [r.title, r.summary]),
    [raw],
  );
  const { map, available } = useTranslations(toTranslate);

  const items: NewsEntry[] = raw.map((r) => {
    const tTitle = r.source.translate ? map.get(r.title) ?? r.title : r.title;
    const tSummary = r.source.translate ? map.get(r.summary) ?? r.summary : r.summary;
    return { ...r, tTitle, tSummary, translated: tTitle !== r.title || tSummary !== r.summary };
  });

  return { items, errors, loading, updatedAt, translationAvailable: available };
}

/**
 * Aggiornamento automatico: ogni `minutes` minuti mentre la pagina è visibile,
 * e subito quando si torna sulla scheda se l'ultimo aggiornamento è vecchio.
 */
function useAutoRefresh(minutes: number) {
  const [tick, setTick] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    const ms = Math.max(1, minutes) * 60_000;
    last.current = Date.now();
    const bump = () => {
      last.current = Date.now();
      setTick((t) => t + 1);
    };
    const id = setInterval(() => {
      if (document.visibilityState === "visible") bump();
    }, ms);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current >= ms) bump();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [minutes]);
  return tick;
}
