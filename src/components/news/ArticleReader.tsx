"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { useHub } from "@/lib/store";
import { learn } from "@/lib/interests";
import { useTranslations } from "@/lib/translations";
import { timeAgo } from "@/lib/fetcher";

type Block = { t: "h" | "p" | "li" | "quote"; text: string } | { t: "img"; src: string; alt: string };
interface Article {
  url: string;
  title: string;
  byline: string;
  siteName: string;
  lang: string;
  published: string;
  image: string;
  blocks: Block[];
  words: number;
}

export default function ArticleReader() {
  const params = useSearchParams();
  const url = params.get("url") ?? "";
  const sourceId = params.get("s") ?? "";
  const { state, update } = useHub();
  const source = state.news.sources.find((s) => s.id === sourceId);

  const [data, setData] = useState<{ url: string; article?: Article; error?: string } | null>(null);
  const [translateChoice, setTranslateChoice] = useState<boolean | null>(null);

  useEffect(() => {
    if (!url) return;
    let off = false;
    apiFetch(`/api/article?url=${encodeURIComponent(url)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!off) setData(r.ok ? { url, article: d } : { url, error: d.error ?? "Errore" });
      })
      .catch((e: Error) => !off && setData({ url, error: e.message }));
    return () => {
      off = true;
    };
  }, [url]);

  const article = data?.url === url ? data.article : undefined;
  const error = data?.url === url ? data.error : undefined;
  const foreign = !!article && article.lang !== "" && article.lang !== "it";
  const translate = translateChoice ?? (source?.translate ?? foreign);

  const texts = useMemo(() => {
    if (!article || !translate) return [];
    const t = [article.title, ...article.blocks.flatMap((b) => ("text" in b ? [b.text] : []))];
    return t.filter((x) => x.length <= 1500);
  }, [article, translate]);
  const { map, available } = useTranslations(texts);
  const tr = (s: string) => (translate ? map.get(s) ?? s : s);

  const saved = state.news.saved.some((s) => s.link === url);
  const toggleSave = () =>
    article &&
    update((s) => ({
      ...s,
      interests: saved || !sourceId ? s.interests : learn(s.interests, sourceId, article.title, 1.5),
      news: {
        ...s.news,
        saved: saved
          ? s.news.saved.filter((x) => x.link !== url)
          : [{ id: url, title: tr(article.title), link: url, source: article.siteName, date: article.published || null }, ...s.news.saved],
      },
    }));

  if (!url) return <p className="card">Nessun articolo indicato. <Link href="/notizie" className="underline">Torna alle notizie</Link></p>;

  const minutes = article ? Math.max(1, Math.round(article.words / 200)) : 0;
  const pending = translate && available && texts.some((t) => !map.has(t));

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href="/notizie" className="btn">← Notizie</Link>
        <div className="flex-1" />
        {article && (
          <>
            <button className="btn" onClick={() => setTranslateChoice(!translate)}>
              {translate ? "Mostra originale" : "Traduci in italiano"}
            </button>
            <button className="btn" onClick={toggleSave}>{saved ? "★ Salvato" : "☆ Salva"}</button>
          </>
        )}
        <a className="btn" href={url} target="_blank" rel="noopener noreferrer">Apri sul sito ↗</a>
      </div>

      {!article && !error && <div className="card animate-pulse text-muted">Carico l&apos;articolo…</div>}

      {error && (
        <div className="card space-y-3">
          <p className="font-medium">Non riesco a mostrare questo articolo dentro l&apos;hub.</p>
          <p className="text-muted">{error}. Alcuni siti lo impediscono o sono a pagamento.</p>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-primary" href={url} target="_blank" rel="noopener noreferrer">Apri sul sito originale</a>
            <a className="btn" href={`https://translate.google.com/translate?sl=auto&tl=it&u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">
              Apri tradotto con Google
            </a>
          </div>
        </div>
      )}

      {article && (
        <article className="card space-y-4 px-6 py-6 text-[1.15em] leading-relaxed sm:px-10">
          <header className="space-y-2">
            <p className="text-[0.85em] text-muted">
              {article.siteName}
              {article.published && ` · ${timeAgo(article.published)}`} · {minutes} min di lettura
              {translate && available === false && " · traduzione non attiva (manca la chiave DeepL)"}
              {pending && " · traduzione in corso…"}
            </p>
            <h1 className="text-[1.6em] font-bold leading-tight">{tr(article.title)}</h1>
            {article.byline && <p className="text-muted">{article.byline}</p>}
          </header>
          {article.image && !article.blocks.some((b) => b.t === "img") && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={article.image} alt="" className="w-full rounded-lg" />
          )}
          {article.blocks.map((b, i) => {
            if (b.t === "img")
              // eslint-disable-next-line @next/next/no-img-element
              return <img key={i} src={b.src} alt={b.alt} className="mx-auto max-h-[480px] rounded-lg" loading="lazy" />;
            if (b.t === "h") return <h2 key={i} className="pt-2 text-[1.2em] font-semibold">{tr(b.text)}</h2>;
            if (b.t === "li") return <p key={i} className="pl-5 before:-ml-4 before:mr-2 before:content-['•']">{tr(b.text)}</p>;
            if (b.t === "quote") return <blockquote key={i} className="border-l-4 border-[var(--series-1)] pl-4 italic text-muted">{tr(b.text)}</blockquote>;
            return <p key={i}>{tr(b.text)}</p>;
          })}
          <footer className="border-t border-line pt-4 text-[0.85em] text-muted">
            Testo estratto da {article.siteName}.{" "}
            <a href={url} target="_blank" rel="noopener noreferrer" className="underline">Leggi l&apos;originale</a>
          </footer>
        </article>
      )}
    </div>
  );
}
