"use client";

import { useState } from "react";
import { useHub } from "@/lib/store";
import { learn } from "@/lib/interests";
import { timeAgo } from "@/lib/fetcher";
import type { NewsEntry } from "./useNews";
import Link from "next/link";
import { readerHref } from "./readerLink";

export default function NewsCard({ item, compact = false }: { item: NewsEntry; compact?: boolean }) {
  const { state, update } = useHub();
  const [original, setOriginal] = useState(false);
  const saved = state.news.saved.some((s) => s.id === item.key);
  const title = original ? item.title : item.tTitle;
  const summary = original ? item.summary : item.tSummary;

  const onOpen = () => update((s) => ({ ...s, interests: learn(s.interests, item.source.id, item.title, 1) }));

  const toggleSave = () =>
    update((s) => ({
      ...s,
      interests: saved ? s.interests : learn(s.interests, item.source.id, item.title, 1.5),
      news: {
        ...s.news,
        saved: saved
          ? s.news.saved.filter((x) => x.id !== item.key)
          : [{ id: item.key, title: item.tTitle, link: item.link, source: item.source.title, date: item.date }, ...s.news.saved],
      },
    }));

  const hide = () =>
    update((s) => ({
      ...s,
      interests: learn(s.interests, item.source.id, item.title, -1),
      news: { ...s.news, hidden: [...s.news.hidden, item.key].slice(-1000) },
    }));

  return (
    <article className={`flex gap-4 ${compact ? "py-2" : "card"}`}>
      {!compact && item.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.image} alt="" className="hidden h-24 w-36 shrink-0 rounded-lg object-cover sm:block" loading="lazy" />
      )}
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 text-[0.85em] text-muted">
          <span className="font-medium text-foreground">{item.source.title}</span>
          {item.date && <span>· {timeAgo(item.date)}</span>}
          {item.translated && (
            <button className="underline" onClick={() => setOriginal((o) => !o)}>
              {original ? "· mostra traduzione" : "· tradotto, mostra originale"}
            </button>
          )}
        </div>
        <h3 className={`font-semibold leading-snug ${compact ? "" : "text-[1.1em]"}`}>
          <Link href={readerHref(item.link, item.source.id)} onClick={onOpen} className="hover:underline">
            {title}
          </Link>
        </h3>
        {!compact && summary && <p className="mt-1 line-clamp-3 text-muted">{summary}</p>}
        {!compact && (
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn py-1" onClick={toggleSave}>{saved ? "★ Salvato" : "☆ Salva"}</button>
            <button className="btn py-1" onClick={hide} title="Nascondi e mostra meno notizie simili">Non mi interessa</button>
            <Link className="btn btn-primary py-1" href={readerHref(item.link, item.source.id)} onClick={onOpen}>Leggi qui</Link>
            <a className="btn py-1" href={item.link} target="_blank" rel="noopener noreferrer" onClick={onOpen}>Sito originale ↗</a>
          </div>
        )}
      </div>
    </article>
  );
}
