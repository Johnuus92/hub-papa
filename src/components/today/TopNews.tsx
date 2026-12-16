"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Newspaper, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { useMultiJson } from "@/lib/fetcher";
import type { Feed } from "@/lib/feed-types";

const CACHE = "hub:ai-notizie-web";
const OPEN = "hub:notizie-giorno-aperto";

/**
 * Fonte diversa dai giornali scelti nella sezione Notizie: Google News in italiano (gratis, RSS pubblico),
 * prima pagina più esteri ed economia. Ogni voce ha la testata in fondo al titolo («… - ANSA»).
 */
const WEB = [
  { key: "top", url: "https://news.google.com/rss?hl=it&gl=IT&ceid=IT:it" },
  { key: "world", url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=it&gl=IT&ceid=IT:it" },
  { key: "business", url: "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=it&gl=IT&ceid=IT:it" },
];
const FEEDS = WEB.map((w) => ({ key: w.key, url: `/api/feed?url=${encodeURIComponent(w.url)}` }));
interface WebItem {
  title: string;
  summary: string;
  link: string;
  source: string;
  date: string | null;
  section: string;
}

interface Story {
  title: string;
  text: string;
  topic: string;
  refs: number[];
}
interface Cached {
  day: string;
  at: number;
  stories: Story[];
  links: { title: string; link: string; source: string }[];
}

const STOP = new Set("della dello delle degli dalla dalle nella nelle sulla sulle con per tra fra che non una uno gli le la il lo dei del al alla ai agli più come dopo anche sono stato essere questo questa nuovo nuova the and for with from after over into".split(" "));
const words = (t: string) => new Set(t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)));

/** Senza IA: le notizie riprese da più testate (parole in comune nel titolo), poi le più recenti. */
function ruleStories(list: WebItem[]): { stories: Story[] } {
  const ws = list.map((n) => words(n.title));
  const used = new Set<number>();
  const groups: number[][] = [];
  list.forEach((_, i) => {
    if (used.has(i)) return;
    const g = [i];
    used.add(i);
    list.forEach((m, j) => {
      if (used.has(j) || m.source === list[i].source) return;
      const common = [...ws[i]].filter((w) => ws[j].has(w)).length;
      if (common >= 2) {
        g.push(j);
        used.add(j);
      }
    });
    groups.push(g);
  });
  // la prima pagina di Google News è già in ordine di importanza: conta prima quella
  groups.sort((a, b) => b.length - a.length || a[0] - b[0]);
  return { stories: groups.slice(0, 8).map((g) => ({ title: list[g[0]].title, text: "", topic: "", refs: g })) };
}

/** Le notizie principali del giorno, scritte dall'IA a partire dai feed scelti, separate dal riassunto della giornata. */
export default function TopNews() {
  const { results, loading } = useMultiJson<Feed>(FEEDS);
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [cache, setCache] = useState<Cached | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const asked = useRef(false);
  const day = new Date().toLocaleDateString("en-CA");

  // titoli dal web: «Titolo - Testata» → titolo e testata; doppioni tolti
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const out: WebItem[] = [];
    for (const w of WEB)
      for (const it of (results[w.key]?.items ?? []).slice(0, w.key === "top" ? 40 : 20)) {
        const m = /^(.*\S)\s+[-–—]\s+([^-–—]{2,60})$/.exec(it.title);
        const title = m ? m[1] : it.title;
        const k = title.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ title, source: m ? m[2] : "Google News", link: it.link, summary: it.summary.replace(/\s+/g, " ").slice(0, 220), date: it.date, section: w.key });
      }
    return out.slice(0, 80);
  }, [results]);

  useEffect(() => {
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferenza locale: riquadro aperto o chiuso
    setOpen(localStorage.getItem(OPEN) === "1");
    fetch("/api/ai/giornata")
      .then((r) => r.json())
      .then((d: { available?: boolean }) => alive && setAvailable(!!d.available))
      .catch(() => alive && setAvailable(false));
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) ?? "null") as Cached | null;
       
      if (c) setCache(c);
    } catch {}
    return () => {
      alive = false;
    };
  }, []);

  async function generate() {
    if (recent.length < 3) return;
    setBusy(true);
    setErr("");
    try {
      const r = await apiFetch("/api/ai/notizie", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: recent.map((n) => ({ t: n.title, s: n.summary, f: n.source })) }) });
      const d = (await r.json()) as { items?: Story[]; error?: string };
      if (!r.ok || !d.items?.length) throw new Error(d.error || "Nessuna risposta");
      const c: Cached = { day, at: Date.now(), stories: d.items, links: recent.map((n) => ({ title: n.title, link: n.link, source: n.source })) };
      setCache(c);
      localStorage.setItem(CACHE, JSON.stringify(c));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Errore");
    } finally {
      setBusy(false);
    }
  }

  // una volta al giorno in automatico, appena ci sono abbastanza articoli; poi a richiesta
  useEffect(() => {
    if (!available || busy || asked.current || loading || recent.length < 8 || cache?.day === day) return;
    asked.current = true;
    void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- generate legge lo stato corrente
  }, [available, loading, recent.length, cache?.day, day]);

  const toggle = () => {
    setOpen((o) => {
      localStorage.setItem(OPEN, o ? "0" : "1");
      return !o;
    });
  };
  const ai = available && cache?.day === day ? cache : null;
  const fallback = !ai ? ruleStories(recent) : null;
  const stories = ai?.stories ?? fallback?.stories ?? [];
  const links = ai?.links ?? recent.map((n) => ({ title: n.title, link: n.link, source: n.source }));
  const shown = open ? stories : stories.slice(0, 3);

  return (
    <section className="card" data-tour="notizie-giorno">
      <div className="mb-3 flex items-center gap-2">
        <Newspaper size={18} className="text-primary" />
        <h2 className="flex-1 font-semibold">
          Le notizie del giorno <span className="text-[0.8em] font-normal text-muted">dal web</span>
        </h2>
        {available && (
          <button className="btn-icon h-8 w-8" onClick={generate} disabled={busy || recent.length < 3} aria-label="Rifai la selezione con l'IA" title="Rifai la selezione con l'IA">
            <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
          </button>
        )}
      </div>
      {busy && !ai && <p className="text-muted">L&apos;IA sta leggendo le notizie dal web…</p>}
      {!busy && !stories.length && <p className="text-muted">{loading ? "Carico le notizie…" : "Notizie dal web non disponibili in questo momento."}</p>}
      <ol className={open ? "grid gap-x-8 lg:grid-cols-2 [&>li]:border-b [&>li]:border-line" : "flex flex-col divide-y divide-line"}>
        {shown.map((s, i) => {
          // un link per testata
          const refs = s.refs.map((k) => links[k]).filter((r, k, all) => r && all.findIndex((x) => x?.source === r.source) === k);
          const sources = [...new Set(refs.map((r) => r.source))];
          return (
            <li key={i} className={`flex gap-3 ${open ? "py-3" : "py-1.5 first:pt-0 last:pb-0"}`}>
              <span className="mt-0.5 w-5 shrink-0 text-right font-bold tabular-nums text-muted">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold leading-snug">
                  {s.topic && <span className="mr-2 rounded-md bg-hover px-1.5 py-0.5 align-middle text-[0.7em] font-bold uppercase tracking-wide text-muted">{s.topic}</span>}
                  {refs[0] ? (
                    <Link href={`/notizie/leggi?url=${encodeURIComponent(refs[0].link)}`} className="hover:underline">{s.title}</Link>
                  ) : (
                    s.title
                  )}
                </h3>
                {open && s.text && <p className="mt-0.5 text-[0.95em] leading-relaxed text-muted">{s.text}</p>}
                {open && refs.length > 0 && (
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.82em]">
                    {refs.slice(0, 4).map((r) => (
                      <Link key={r.link} href={`/notizie/leggi?url=${encodeURIComponent(r.link)}`} className="text-primary hover:underline" title={r.title}>
                        {r.source}
                      </Link>
                    ))}
                    {sources.length > 1 && <span className="text-muted">· ripresa da {sources.length} testate</span>}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {stories.length > 3 && (
        <button className="mt-2 inline-flex items-center gap-1 text-[0.9em] font-medium text-primary hover:underline" onClick={toggle} aria-expanded={open}>
          <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} />
          {open ? "Mostra meno" : `Mostra tutte (${stories.length}) con sintesi e fonti`}
        </button>
      )}
      {open && (
      <p className="mt-3 text-[0.8em] text-muted">
        {ai
          ? `Selezione scritta dall'IA alle ${new Date(ai.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })} dalle notizie di Google News, diverse dai giornali della sezione Notizie.`
          : available === false
            ? "Prima pagina di Google News. Con l'IA gratuita attiva le sceglie e riassume lei, vedi la guida «IA gratuita»."
            : "Prima pagina di Google News."}
        {err && <span className="text-amber-600" title={err}> L&apos;IA questa volta non ha risposto bene: riprova con il pulsante in alto.</span>}{" "}
        <Link href="/notizie" className="hover:underline">I tuoi giornali</Link>
      </p>
      )}
    </section>
  );
}
