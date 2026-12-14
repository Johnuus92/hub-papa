"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Newspaper, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { useHub } from "@/lib/store";
import { useNews, type NewsEntry } from "@/components/news/useNews";

const CACHE = "hub:ai-notizie";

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
function ruleStories(list: NewsEntry[]): { stories: Story[] } {
  const ws = list.map((n) => words(n.tTitle));
  const used = new Set<number>();
  const groups: number[][] = [];
  list.forEach((_, i) => {
    if (used.has(i)) return;
    const g = [i];
    used.add(i);
    list.forEach((m, j) => {
      if (used.has(j) || m.source.id === list[i].source.id) return;
      const common = [...ws[i]].filter((w) => ws[j].has(w)).length;
      if (common >= 2) {
        g.push(j);
        used.add(j);
      }
    });
    groups.push(g);
  });
  groups.sort((a, b) => b.length - a.length || (list[b[0]].date ?? "").localeCompare(list[a[0]].date ?? ""));
  return { stories: groups.slice(0, 6).map((g) => ({ title: list[g[0]].tTitle, text: list[g[0]].tSummary.slice(0, 220), topic: "", refs: g })) };
}

/** Le notizie principali del giorno, scritte dall'IA a partire dai feed scelti, separate dal riassunto della giornata. */
export default function TopNews() {
  const { state } = useHub();
  const { items, loading } = useNews();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [cache, setCache] = useState<Cached | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const asked = useRef(false);
  const day = new Date().toLocaleDateString("en-CA");

  // articoli recenti, i più recenti prima, al massimo 10 per testata
  const recent = useMemo(() => {
    const per = new Map<string, number>();
    // da ieri pomeriggio in poi
    const since = new Date(new Date(day + "T00:00:00").getTime() - 10 * 3600 * 1000).toISOString();
    return items
      .filter((n) => !n.audio && (!n.date || n.date >= since))
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
      .filter((n) => {
        const k = (per.get(n.source.id) ?? 0) + 1;
        per.set(n.source.id, k);
        return k <= 10;
      })
      .slice(0, 80);
  }, [items, day]);

  useEffect(() => {
    let alive = true;
    fetch("/api/ai/giornata")
      .then((r) => r.json())
      .then((d: { available?: boolean }) => alive && setAvailable(!!d.available))
      .catch(() => alive && setAvailable(false));
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) ?? "null") as Cached | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura della cache locale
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
      const r = await apiFetch("/api/ai/notizie", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: recent.map((n) => ({ t: n.tTitle, s: n.tSummary.slice(0, 220), f: n.source.title })) }) });
      const d = (await r.json()) as { items?: Story[]; error?: string };
      if (!r.ok || !d.items?.length) throw new Error(d.error || "Nessuna risposta");
      const c: Cached = { day, at: Date.now(), stories: d.items, links: recent.map((n) => ({ title: n.tTitle, link: n.link, source: n.source.title })) };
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

  if (!state.news.sources.length) return null;
  const ai = available && cache?.day === day ? cache : null;
  const fallback = !ai ? ruleStories(recent) : null;
  const stories = ai?.stories ?? fallback?.stories ?? [];
  const links = ai?.links ?? recent.map((n) => ({ title: n.tTitle, link: n.link, source: n.source.title }));

  return (
    <section className="card">
      <div className="mb-3 flex items-center gap-2">
        <Newspaper size={18} className="text-primary" />
        <h2 className="flex-1 font-semibold">Le notizie del giorno</h2>
        {available && (
          <button className="btn-icon h-8 w-8" onClick={generate} disabled={busy || recent.length < 3} aria-label="Rifai la selezione con l'IA" title="Rifai la selezione con l'IA">
            <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
          </button>
        )}
      </div>
      {busy && !ai && <p className="text-muted">L&apos;IA sta leggendo i tuoi giornali…</p>}
      {!busy && !stories.length && <p className="text-muted">{loading ? "Carico le notizie…" : "Ancora poche notizie oggi dai tuoi giornali."}</p>}
      <ol className="flex flex-col divide-y divide-line">
        {stories.map((s, i) => {
          // un link per testata
          const refs = s.refs.map((k) => links[k]).filter((r, k, all) => r && all.findIndex((x) => x?.source === r.source) === k);
          const sources = [...new Set(refs.map((r) => r.source))];
          return (
            <li key={i} className="flex gap-3 py-3 first:pt-0 last:pb-0">
              <span className="mt-0.5 w-5 shrink-0 text-right font-bold tabular-nums text-muted">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold leading-snug">
                  {s.topic && <span className="mr-2 rounded-md bg-hover px-1.5 py-0.5 align-middle text-[0.7em] font-bold uppercase tracking-wide text-muted">{s.topic}</span>}
                  {s.title}
                </h3>
                {s.text && <p className="mt-0.5 text-[0.95em] leading-relaxed text-muted">{s.text}</p>}
                {refs.length > 0 && (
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
      <p className="mt-3 text-[0.8em] text-muted">
        {ai
          ? `Selezione scritta dall'IA alle ${new Date(ai.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })} dai giornali che segui.`
          : available === false
            ? "Selezione automatica (le notizie riprese da più giornali). Con l'IA gratuita attiva le scrive lei, vedi la guida «IA gratuita»."
            : "Selezione automatica dai giornali che segui."}
        {err && <span className="text-critical"> {err}</span>}{" "}
        <Link href="/notizie" className="hover:underline">Tutte le notizie</Link>
      </p>
    </section>
  );
}
