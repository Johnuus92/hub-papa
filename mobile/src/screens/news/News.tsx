"use client";

import { useMemo, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, EyeOff, Languages, Newspaper, Settings2, Share, SquareArrowOutUpRight, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { topWords, learn } from "@/lib/interests";
import { timeAgo } from "@/lib/fetcher";
import { useNews, type NewsEntry } from "@/components/news/useNews";
import { readerHref } from "@/components/news/readerLink";
import Screen from "@m/ui/Screen";
import { BarButton, Empty, Loading, SearchField, Section, Segmented, useLongPress } from "@m/ui/kit";
import { SwipeRow, contextMenu, toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";
import { share } from "@m/system/device";

type Tab = "perte" | "recenti" | "salvati";

/** Notizie in stile Apple News: elenco con foto, scorrimento per salvare o nascondere, lettura dentro l'app. */
export default function News() {
  const { state, update } = useHub();
  void update;
  const nav = useNav();
  const [refresh, setRefresh] = useState(0);
  const { items, errors, loading, updatedAt } = useNews(refresh);
  const [tab, setTab] = useState<Tab>("perte");
  const [source, setSource] = useState("tutte");
  const [q, setQ] = useState("");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => source === "tutte" || i.source.id === source)
      .filter((i) => !needle || `${i.tTitle} ${i.title} ${i.tSummary}`.toLowerCase().includes(needle))
      .sort((a, b) => (tab === "perte" ? b.score - a.score : (b.date ?? "").localeCompare(a.date ?? "")))
      .slice(0, 80);
  }, [items, source, q, tab]);
  const likes = topWords(state.interests);
  const errorList = Object.keys(errors).map((id) => state.news.sources.find((s) => s.id === id)?.title).filter(Boolean);
  const hero = tab !== "salvati" && !q && shown[0]?.image ? shown[0] : null;

  return (
    <Screen
      title="Notizie"
      large
      right={<BarButton icon={Settings2} label="Le mie fonti" onPress={() => nav.push("/notizie/fonti")} />}
      onRefresh={() => setRefresh((r) => r + 1)}
      header={
        <div className="flex flex-col gap-3">
          <SearchField value={q} onChange={setQ} placeholder="Cerca nelle notizie" />
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "perte", label: "Per te" },
              { value: "recenti", label: "Più recenti" },
              { value: "salvati", label: `Salvati${state.news.saved.length ? ` ${state.news.saved.length}` : ""}` },
            ]}
          />
        </div>
      }
    >
      {tab === "salvati" ? (
        state.news.saved.length === 0 ? (
          <Empty icon={Bookmark} title="Nessun articolo salvato" text="Scorri un articolo verso destra, oppure tienilo premuto e scegli «Salva»." />
        ) : (
          <Section>
            {state.news.saved.map((s) => (
              <SwipeRow key={s.id} right={[{ label: "Togli", color: "var(--ios-red)", icon: Trash2, onPress: () => update((st) => ({ ...st, news: { ...st.news, saved: st.news.saved.filter((x) => x.id !== s.id) } })) }]}>
                <button className="row row-tap !items-start" onClick={() => nav.push(readerHref(s.link))}>
                  <span className="min-w-0 flex-1">
                    <span className="block t-foot font-semibold uppercase text-ios-label2">
                      {s.source} {s.date && `· ${timeAgo(s.date)}`}
                    </span>
                    <span className="mt-0.5 block t-headline">{s.title}</span>
                  </span>
                </button>
              </SwipeRow>
            ))}
          </Section>
        )
      ) : state.news.sources.length === 0 ? (
        <Empty icon={Newspaper} title="Nessuna fonte" text="Scegli i giornali che leggi: le loro notizie arrivano qui da sole." action={<button className="btn-filled" onClick={() => nav.push("/notizie/fonti")}>Scegli le fonti</button>} />
      ) : (
        <>
          {state.news.sources.length > 1 && (
            <div className="snap-x mb-4 gap-2 px-4">
              {[{ id: "tutte", title: "Tutte" }, ...state.news.sources].map((s) => (
                <button key={s.id} onClick={() => setSource(s.id)} className={`whitespace-nowrap rounded-full px-3.5 py-1.5 t-sub font-medium ${source === s.id ? "bg-ios-label text-ios-bg" : "bg-ios-cell"}`}>
                  {s.title}
                </button>
              ))}
            </div>
          )}
          {errorList.length > 0 && <p className="px-4 pb-3 t-foot text-ios-red">Non riesco a leggere: {errorList.join(", ")}</p>}
          {loading && items.length === 0 && <Loading text="Carico le notizie…" />}
          {hero && <Hero item={hero} />}
          {shown.length > 0 && (
            <Section footer={[updatedAt && `Aggiornate alle ${new Date(updatedAt).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`, tab === "perte" && likes.length ? `Ho imparato che ti interessano: ${likes.join(", ")}.` : ""].filter(Boolean).join(" · ")}>
              {(hero ? shown.slice(1) : shown).map((i) => (
                <NewsCell key={i.key} item={i} />
              ))}
            </Section>
          )}
          {!loading && shown.length === 0 && <Empty title="Nessuna notizia" />}
        </>
      )}
    </Screen>
  );
}

function useNewsActions(item: NewsEntry) {
  const { state, update } = useHub();
  const saved = state.news.saved.some((s) => s.id === item.key);
  return {
    saved,
    open: () => update((s) => ({ ...s, interests: learn(s.interests, item.source.id, item.title, 1) })),
    toggleSave: () => {
      update((s) => ({
        ...s,
        interests: saved ? s.interests : learn(s.interests, item.source.id, item.title, 1.5),
        news: { ...s.news, saved: saved ? s.news.saved.filter((x) => x.id !== item.key) : [{ id: item.key, title: item.tTitle, link: item.link, source: item.source.title, date: item.date }, ...s.news.saved] },
      }));
      toast(saved ? "Tolto dai salvati" : "Salvato", saved ? Bookmark : BookmarkCheck);
    },
    hide: () => {
      update((s) => ({ ...s, interests: learn(s.interests, item.source.id, item.title, -1), news: { ...s.news, hidden: [...s.news.hidden, item.key].slice(-1000) } }));
      toast("Ne vedrai meno così", EyeOff);
    },
  };
}

/** Riga di notizia: testata, titolo, riassunto breve e foto a destra. */
function NewsCell({ item }: { item: NewsEntry }) {
  const nav = useNav();
  const a = useNewsActions(item);
  const [original, setOriginal] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const openIt = () => {
    a.open();
    nav.push(readerHref(item.link, item.source.id));
  };
  const lp = useLongPress(() =>
    contextMenu(ref.current, [
      { label: a.saved ? "Togli dai salvati" : "Salva", icon: Bookmark, onPress: a.toggleSave },
      { label: "Condividi", icon: Share, onPress: () => void share({ title: item.tTitle, url: item.link }) },
      ...(item.translated ? [{ label: original ? "Mostra traduzione" : "Mostra originale", icon: Languages, onPress: () => setOriginal((o) => !o) }] : []),
      { label: "Apri sul sito", icon: SquareArrowOutUpRight, onPress: () => (a.open(), window.open(item.link, "_blank", "noopener")) },
      { label: "Non mi interessa", icon: EyeOff, destructive: true, onPress: a.hide },
    ]),
  );
  return (
    <SwipeRow left={[{ label: a.saved ? "Togli" : "Salva", color: "var(--ios-orange)", icon: Bookmark, onPress: a.toggleSave }]} right={[{ label: "Nascondi", color: "var(--ios-gray)", icon: EyeOff, onPress: a.hide }]}>
      <button ref={ref} className="row row-tap !items-start !py-3" onClick={lp.wrap(openIt)} {...lp.handlers}>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 t-foot font-semibold uppercase tracking-tight text-ios-label2">
            <span className="truncate">{item.source.title}</span>
            {item.translated && <Languages size={12} className="shrink-0" aria-label="Tradotto" />}
            {a.saved && <BookmarkCheck size={12} className="shrink-0 text-ios-orange" />}
          </span>
          <span className="mt-0.5 line-clamp-3 t-headline">{original ? item.title : item.tTitle}</span>
          {item.date && <span className="mt-1 block t-foot text-ios-label2">{timeAgo(item.date)}</span>}
        </span>
        {item.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.image} alt="" loading="lazy" className="h-[74px] w-[74px] shrink-0 rounded-lg object-cover" />
        )}
      </button>
    </SwipeRow>
  );
}

/** Prima notizia in grande, con la foto. */
function Hero({ item }: { item: NewsEntry }) {
  const nav = useNav();
  const a = useNewsActions(item);
  return (
    <button
      className="press m-card mb-6 block text-left"
      onClick={() => {
        a.open();
        nav.push(readerHref(item.link, item.source.id));
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.image!} alt="" className="aspect-[16/9] w-full object-cover" />
      <span className="block p-4">
        <span className="block t-foot font-semibold uppercase text-ios-label2">{item.source.title}</span>
        <span className="mt-1 block t-title3">{item.tTitle}</span>
        {item.tSummary && <span className="mt-1 line-clamp-2 block t-sub text-ios-label2">{item.tSummary}</span>}
      </span>
    </button>
  );
}
