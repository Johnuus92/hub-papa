"use client";

import { useMemo, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson } from "@/lib/fetcher";
import { CATALOG_SIZE, NEWS_CATALOG, type CatalogFeed } from "@/lib/news-catalog";

type Found = { feedUrl: string; title: string; siteUrl: string };

/** Elenco di siti con feed RSS da spuntare: l'hub aggiunge (o toglie) la fonte da solo. */
/** Aggiunge o toglie un sito del catalogo (usato anche dalla configurazione guidata). */
export function useCatalog() {
  const { state, update } = useHub();
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const chosen = useMemo(() => {
    const set = new Set<string>();
    for (const s of state.news.sources) {
      if (s.catalog) set.add(s.catalog);
      set.add(s.feedUrl);
    }
    return set;
  }, [state.news.sources]);

  const isOn = (c: CatalogFeed) => chosen.has(c.feed);

  async function toggle(c: CatalogFeed) {
    if (busy[c.feed]) return;
    if (isOn(c)) {
      update((s) => ({ ...s, news: { ...s.news, sources: s.news.sources.filter((x) => x.catalog !== c.feed && x.feedUrl !== c.feed) } }));
      return;
    }
    setBusy((b) => ({ ...b, [c.feed]: true }));
    setFailed((f) => ({ ...f, [c.feed]: false }));
    let d: Found | null = null;
    // Prima il feed noto; se ha cambiato indirizzo lo si cerca partendo dal sito.
    for (const u of [c.feed, c.site]) {
      try {
        d = await getJson<Found>(`/api/discover?url=${encodeURIComponent(u)}`);
        break;
      } catch {
        /* prova il prossimo */
      }
    }
    setBusy((b) => ({ ...b, [c.feed]: false }));
    if (!d) {
      setFailed((f) => ({ ...f, [c.feed]: true }));
      return;
    }
    const found = d;
    update((s) =>
      s.news.sources.some((x) => x.feedUrl === found.feedUrl || x.catalog === c.feed)
        ? s
        : { ...s, news: { ...s.news, sources: [...s.news.sources, { id: newId(), title: c.name, feedUrl: found.feedUrl, siteUrl: c.site, translate: !!c.en, catalog: c.feed }] } },
    );
  }

  return { isOn, toggle, busy, failed };
}

export default function NewsCatalog() {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string>("tutti");

  const { isOn, toggle, busy, failed } = useCatalog();
  const needle = q.trim().toLowerCase();
  const groups = NEWS_CATALOG.filter((g) => group === "tutti" || g.id === group)
    .map((g) => ({ ...g, feeds: g.feeds.filter((c) => !needle || c.name.toLowerCase().includes(needle) || c.site.includes(needle)) }))
    .filter((g) => g.feeds.length);

  const count = NEWS_CATALOG.reduce((n, g) => n + g.feeds.filter(isOn).length, 0);

  return (
    <div className="@container flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input className="input w-full pl-9" placeholder={`Cerca tra ${CATALOG_SIZE} siti…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca un sito di notizie" />
        </label>
        <span className="text-[0.9em] text-muted" role="status">{count ? `${count} scelti` : "Nessuno scelto"}</span>
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Categorie">
        {[{ id: "tutti", label: "Tutti" }, ...NEWS_CATALOG].map((g) => (
          <button
            key={g.id}
            role="tab"
            aria-selected={group === g.id}
            onClick={() => setGroup(g.id)}
            className={`rounded-full border px-3 py-1 text-[0.9em] ${group === g.id ? "border-primary bg-primary text-primary-fg" : "border-line hover:bg-hover"}`}
          >
            {g.label}
          </button>
        ))}
      </div>
      <div className="flex max-h-[26rem] flex-col gap-4 overflow-y-auto pr-1">
        {groups.map((g) => (
          <section key={g.id}>
            <h3 className="mb-1.5 text-[0.85em] font-semibold uppercase tracking-wide text-muted">{g.label}</h3>
            <ul className="grid gap-1.5 @md:grid-cols-2 @4xl:grid-cols-3">
              {g.feeds.map((c) => {
                const on = isOn(c);
                const wait = busy[c.feed];
                return (
                  <li key={c.feed}>
                    <button
                      onClick={() => void toggle(c)}
                      aria-pressed={on}
                      className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left ${on ? "border-primary bg-primary/10" : "border-line hover:bg-hover"}`}
                    >
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${on ? "border-primary bg-primary text-primary-fg" : "border-line"}`}>
                        {wait ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" /> : on ? <Check className="h-3.5 w-3.5" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{c.name}</span>
                        <span className="block truncate text-[0.8em] text-muted">
                          {failed[c.feed] ? <span className="text-critical">Feed non raggiungibile ora, riprova più tardi</span> : `${new URL(c.site).hostname.replace(/^www\./, "")}${c.en ? " · tradotto" : ""}`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {!groups.length && <p className="text-muted">Nessun sito con questo nome. Puoi aggiungerlo a mano qui sotto.</p>}
      </div>
    </div>
  );
}
