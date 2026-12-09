"use client";

import Link from "next/link";
import { useNews } from "@/components/news/useNews";
import NewsCard from "@/components/news/NewsCard";
import { useHub } from "@/lib/store";

export default function UltimeNotizie() {
  const { state } = useHub();
  const { items, loading } = useNews();

  if (state.news.sources.length === 0)
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-muted">Aggiungi i tuoi siti di notizie preferiti per vederle qui, tradotte e ordinate secondo i tuoi gusti.</p>
        <Link href="/notizie" className="btn btn-primary">Aggiungi fonti</Link>
      </div>
    );

  const top = [...items].sort((a, b) => b.score - a.score).slice(0, 8);
  return (
    <div className="flex flex-col gap-2">
      {loading && top.length === 0 && <p className="text-muted">Carico…</p>}
      <div className="grid grid-cols-1 gap-x-8 divide-y divide-line md:grid-cols-2 md:divide-y-0">
        {top.map((i) => <NewsCard key={i.key} item={i} compact />)}
      </div>
      <Link href="/notizie" className="btn self-start">Tutte le notizie</Link>
    </div>
  );
}
