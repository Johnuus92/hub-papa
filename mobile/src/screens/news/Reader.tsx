"use client";

import { useEffect, useMemo, useState } from "react";
import { AArrowDown, AArrowUp, Bookmark, BookmarkCheck, Languages, Share, SquareArrowOutUpRight } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { useHub } from "@/lib/store";
import { learn } from "@/lib/interests";
import { useTranslations } from "@/lib/translations";
import { timeAgo } from "@/lib/fetcher";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { BarButton, Loading } from "@m/ui/kit";
import { toast } from "@m/ui/overlays";
import { share } from "@m/system/device";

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
const SIZE_KEY = "hub-m:lettore-testo";

/** Lettore degli articoli, come la Lettura di Safari: testo pulito, traduzione, salva e condividi. */
export default function Reader({ route }: { route: Route }) {
  const url = route.query.url ?? "";
  const sourceId = route.query.s ?? "";
  const { state, update } = useHub();
  const source = state.news.sources.find((s) => s.id === sourceId);
  const [data, setData] = useState<{ article?: Article; error?: string } | null>(null);
  const [translateChoice, setTranslateChoice] = useState<boolean | null>(null);
  const [size, setSize] = useState(1.12);

  useEffect(() => {
    const v = Number(localStorage.getItem(SIZE_KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferenza salvata sul telefono
    if (v) setSize(v);
  }, []);
  const changeSize = (d: number) => {
    const v = Math.min(1.6, Math.max(0.9, Math.round((size + d) * 100) / 100));
    setSize(v);
    localStorage.setItem(SIZE_KEY, String(v));
  };

  useEffect(() => {
    if (!url) return;
    let off = false;
    apiFetch(`/api/article?url=${encodeURIComponent(url)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!off) setData(r.ok ? { article: d } : { error: d.error ?? "Errore" });
      })
      .catch((e: Error) => !off && setData({ error: e.message }));
    return () => {
      off = true;
    };
  }, [url]);

  const article = data?.article;
  const foreign = !!article && article.lang !== "" && article.lang !== "it";
  const translate = translateChoice ?? source?.translate ?? foreign;
  const texts = useMemo(() => {
    if (!article || !translate) return [];
    return [article.title, ...article.blocks.flatMap((b) => ("text" in b ? [b.text] : []))].filter((x) => x.length <= 1500);
  }, [article, translate]);
  const { map, available } = useTranslations(texts);
  const tr = (s: string) => (translate ? (map.get(s) ?? s) : s);
  const saved = state.news.saved.some((s) => s.link === url);
  const toggleSave = () => {
    if (!article) return;
    update((s) => ({
      ...s,
      interests: saved || !sourceId ? s.interests : learn(s.interests, sourceId, article.title, 1.5),
      news: { ...s.news, saved: saved ? s.news.saved.filter((x) => x.link !== url) : [{ id: url, title: tr(article.title), link: url, source: article.siteName, date: article.published || null }, ...s.news.saved] },
    }));
    toast(saved ? "Tolto dai salvati" : "Salvato", saved ? Bookmark : BookmarkCheck);
  };
  const pending = translate && available && texts.some((t) => !map.has(t));
  const minutes = article ? Math.max(1, Math.round(article.words / 200)) : 0;

  return (
    <Screen
      title={article?.siteName ?? "Articolo"}
      right={article ? <BarButton icon={saved ? BookmarkCheck : Bookmark} label={saved ? "Togli dai salvati" : "Salva"} onPress={toggleSave} /> : undefined}
      toolbar={
        <>
          <button className="tap flex h-10 w-10 items-center justify-center text-tint" onClick={() => changeSize(-0.08)} aria-label="Testo più piccolo">
            <AArrowDown size={22} />
          </button>
          <button className="tap flex h-10 w-10 items-center justify-center text-tint" onClick={() => changeSize(0.08)} aria-label="Testo più grande">
            <AArrowUp size={22} />
          </button>
          <button className={`tap flex h-10 items-center gap-1 px-2 ${translate ? "text-tint" : "text-ios-label2"}`} onClick={() => setTranslateChoice(!translate)} aria-label={translate ? "Mostra originale" : "Traduci in italiano"}>
            <Languages size={22} />
            <span className="t-foot font-semibold">{translate ? "Italiano" : "Originale"}</span>
          </button>
          <button className="tap flex h-10 w-10 items-center justify-center text-tint" onClick={() => void share({ title: article ? tr(article.title) : undefined, url })} aria-label="Condividi">
            <Share size={22} />
          </button>
          <a className="tap flex h-10 w-10 items-center justify-center text-tint" href={url} target="_blank" rel="noopener noreferrer" aria-label="Apri sul sito">
            <SquareArrowOutUpRight size={22} />
          </a>
        </>
      }
    >
      {!data && <Loading text="Carico l'articolo…" />}
      {data?.error && (
        <div className="px-6 py-10 text-center">
          <p className="t-headline">Non riesco a mostrare questo articolo qui.</p>
          <p className="mt-1 t-callout text-ios-label2">{data.error}. Alcuni siti lo impediscono o sono a pagamento.</p>
          <div className="mt-5 flex flex-col gap-2">
            <a className="btn-filled" href={url} target="_blank" rel="noopener noreferrer">
              Apri sul sito originale
            </a>
            <a className="btn-plain py-2" href={`https://translate.google.com/translate?sl=auto&tl=it&u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">
              Apri tradotto con Google
            </a>
          </div>
        </div>
      )}
      {article && (
        <article className="selectable px-5 pb-6" style={{ fontSize: `${size}rem`, lineHeight: 1.55 }}>
          <p className="t-foot uppercase text-ios-label2" style={{ fontSize: "0.78rem" }}>
            {article.siteName}
            {article.published && ` · ${timeAgo(article.published)}`} · {minutes} min
            {pending && " · traduco…"}
            {translate && available === false && " · traduzione non attiva"}
          </p>
          <h1 className="mt-2 font-bold leading-tight tracking-tight" style={{ fontSize: "1.55em" }}>
            {tr(article.title)}
          </h1>
          {article.byline && <p className="mt-2 text-ios-label2" style={{ fontSize: "0.85em" }}>{article.byline}</p>}
          {article.image && !article.blocks.some((b) => b.t === "img") && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={article.image} alt="" className="-mx-5 mt-4 w-[calc(100%+2.5rem)] max-w-none" />
          )}
          <div className="mt-4 flex flex-col gap-4">
            {article.blocks.map((b, i) => {
              if (b.t === "img")
                // eslint-disable-next-line @next/next/no-img-element
                return <img key={i} src={b.src} alt={b.alt} className="rounded-lg" loading="lazy" />;
              if (b.t === "h") return <h2 key={i} className="pt-2 font-semibold" style={{ fontSize: "1.18em" }}>{tr(b.text)}</h2>;
              if (b.t === "li") return <p key={i} className="pl-5 before:-ml-4 before:mr-2 before:content-['•']">{tr(b.text)}</p>;
              if (b.t === "quote") return <blockquote key={i} className="border-l-4 border-tint pl-4 italic text-ios-label2">{tr(b.text)}</blockquote>;
              return <p key={i}>{tr(b.text)}</p>;
            })}
          </div>
          <p className="mt-8 border-t-[0.5px] border-ios-sep pt-4 text-ios-label2" style={{ fontSize: "0.8em" }}>
            Testo estratto da {article.siteName}.
          </p>
        </article>
      )}
    </Screen>
  );
}
