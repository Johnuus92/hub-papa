"use client";

import { readerHref } from "./readerLink";

import Link from "next/link";

import { useMemo, useState } from "react";
import { useHub } from "@/lib/store";
import { topWords } from "@/lib/interests";
import { timeAgo } from "@/lib/fetcher";
import { useNews } from "./useNews";
import NewsCard from "./NewsCard";
import SourceManager from "./SourceManager";

type Tab = "flusso" | "salvati" | "fonti";

export default function NewsPage() {
  const { state, update } = useHub();
  const [refresh, setRefresh] = useState(0);
  const { items, errors, loading, updatedAt, translationAvailable } = useNews(refresh);
  const [tab, setTab] = useState<Tab>(state.news.sources.length ? "flusso" : "fonti");
  const [order, setOrder] = useState<"perte" | "recenti">("perte");
  const [source, setSource] = useState<string>("tutte");
  const [q, setQ] = useState("");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => source === "tutte" || i.source.id === source)
      .filter((i) => !needle || `${i.tTitle} ${i.title} ${i.tSummary}`.toLowerCase().includes(needle))
      .sort((a, b) => (order === "perte" ? b.score - a.score : (b.date ?? "").localeCompare(a.date ?? "")))
      .slice(0, 80);
  }, [items, source, q, order]);

  const likes = topWords(state.interests);
  const errorList = Object.entries(errors);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[1.8em] font-semibold">Notizie</h1>
        <div className="flex gap-2" role="tablist">
          {([["flusso", "Notizie"], ["salvati", `Salvati (${state.news.saved.length})`], ["fonti", "Le mie fonti"]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? "chip-active" : ""}`} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
      </header>

      {tab === "fonti" && (
        <section className="card">
          <SourceManager />
          {translationAvailable === false && (
            <p className="mt-4 text-[0.9em] text-muted">
              La traduzione automatica non è ancora attiva sul server. Nel frattempo ogni articolo straniero ha il pulsante “Apri tradotto”.
            </p>
          )}
        </section>
      )}

      {tab === "salvati" && (
        <section className="card">
          {state.news.saved.length === 0 ? (
            <p className="text-muted">Nessun articolo salvato. Usa “☆ Salva” sulle notizie.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {state.news.saved.map((s) => (
                <li key={s.id} className="flex items-start gap-3 py-2">
                  <div className="flex-1">
                    <div className="text-[0.85em] text-muted">{s.source} {s.date && `· ${timeAgo(s.date)}`}</div>
                    <Link href={readerHref(s.link)} className="font-medium hover:underline">{s.title}</Link>
                  </div>
                  <button className="btn-icon" aria-label="Togli dai salvati" onClick={() => update((st) => ({ ...st, news: { ...st.news, saved: st.news.saved.filter((x) => x.id !== s.id) } }))}>✕</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === "flusso" && (
        <>
          {state.news.sources.length === 0 ? (
            <section className="card">
              <p className="mb-3">Non hai ancora aggiunto fonti di notizie.</p>
              <button className="btn btn-primary" onClick={() => setTab("fonti")}>Aggiungi le tue fonti</button>
            </section>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <input type="search" className="input min-w-56 flex-1" placeholder="Filtra le notizie…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filtra" />
                <select className="input w-auto" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Fonte">
                  <option value="tutte">Tutte le fonti</option>
                  {state.news.sources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
                <select className="input w-auto" value={order} onChange={(e) => setOrder(e.target.value as "perte" | "recenti")} aria-label="Ordine">
                  <option value="perte">Prima quelle per te</option>
                  <option value="recenti">Più recenti</option>
                </select>
                <select
                  className="input w-auto"
                  value={state.settings.newsRefreshMin || 5}
                  onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, newsRefreshMin: Number(e.target.value) } }))}
                  aria-label="Aggiornamento automatico"
                  title="Le notizie si aggiornano da sole"
                >
                  {[2, 5, 10, 15, 30].map((m) => <option key={m} value={m}>Aggiorna ogni {m} min</option>)}
                </select>
                <button className="btn" onClick={() => setRefresh((r) => r + 1)} disabled={loading}>{loading ? "Aggiorno…" : "Aggiorna ora"}</button>
                {updatedAt && (
                  <span className="text-[0.85em] text-muted">
                    Aggiornate alle {new Date(updatedAt).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </div>
              {likes.length > 0 && order === "perte" && (
                <p className="text-[0.9em] text-muted">Ho imparato che ti interessano: {likes.join(", ")}.</p>
              )}
              {errorList.length > 0 && (
                <p className="text-[0.9em] text-critical">
                  ⚠ Non riesco a leggere: {errorList.map(([id]) => state.news.sources.find((s) => s.id === id)?.title).join(", ")}
                </p>
              )}
              {loading && items.length === 0 ? (
                <p className="text-muted">Carico le notizie…</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {shown.map((i) => <NewsCard key={i.key} item={i} />)}
                  {shown.length === 0 && <p className="text-muted">Nessuna notizia.</p>}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
