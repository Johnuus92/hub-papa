"use client";

import { useState } from "react";
import { Check, ChevronDown, Loader2, Play, Plus, Radio, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson, timeAgo } from "@/lib/fetcher";
import { usePlayer } from "@/lib/player";
import type { Video } from "@/lib/feed-types";

export interface FoundVideo {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  date: string | null;
  thumb: string;
  duration: string | null;
  views: number | null;
  live: boolean;
}
export interface FoundChannel {
  channelId: string;
  title: string;
  thumb: string | null;
  description: string;
  subscribers: number | null;
  videos: number | null;
}
export interface SearchResult {
  videos: FoundVideo[];
  channels: FoundChannel[];
  next: string | null;
}
export type SearchKind = "tutto" | "video" | "canali";
export type SearchOrder = "relevance" | "date" | "viewCount";

const compact = new Intl.NumberFormat("it-IT", { notation: "compact", maximumFractionDigits: 1 });
const ORDERS: [SearchOrder, string][] = [["relevance", "Più pertinenti"], ["date", "Più recenti"], ["viewCount", "Più visti"]];

export const searchUrl = (q: string, kind: SearchKind, order: SearchOrder, page = "") =>
  `/api/youtube/search?${new URLSearchParams({ q, tipo: kind, ordine: order, ...(page ? { pagina: page } : {}) })}`;

/** Risultati della ricerca su YouTube: canali da seguire e video da guardare nel lettore dell'hub. */
export default function YouTubeSearch({
  q, kind, order, result, busy, error, onKind, onOrder, onMore, onClose,
}: {
  q: string; kind: SearchKind; order: SearchOrder; result: SearchResult | null; busy: boolean; error: string;
  onKind: (k: SearchKind) => void; onOrder: (o: SearchOrder) => void; onMore: () => void; onClose: () => void;
}) {
  const { play } = usePlayer();
  return (
    <section className="card flex flex-col gap-4" aria-label="Risultati della ricerca" data-tour="yt-risultati">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto min-w-0 truncate text-[1.15em] font-semibold">Risultati per «{q}»</h2>
        <div className="flex gap-1.5" role="tablist">
          {([["tutto", "Tutto"], ["video", "Video"], ["canali", "Canali"]] as [SearchKind, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={kind === k} className={`chip ${kind === k ? "chip-active" : ""}`} onClick={() => onKind(k)}>{l}</button>
          ))}
        </div>
        {kind !== "canali" && (
          <select className="input py-1 text-[0.95em]" value={order} onChange={(e) => onOrder(e.target.value as SearchOrder)} aria-label="Ordine">
            {ORDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        )}
        <button className="btn-icon" onClick={onClose} aria-label="Chiudi la ricerca"><X size={16} /></button>
      </div>

      {error && <p className="text-critical" role="alert">{error}</p>}
      {busy && !result && <p className="flex items-center gap-2 text-muted"><Loader2 size={16} className="animate-spin" /> Cerco su YouTube…</p>}

      {result && result.channels.length > 0 && (
        <div className={kind === "canali" ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3" : "-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1"}>
          {result.channels.map((c) => <ChannelCard key={c.channelId} c={c} wide={kind === "canali"} />)}
        </div>
      )}

      {result && result.videos.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {result.videos.map((v) => (
            <li key={v.id} className="flex flex-col">
              <button
                className="group relative block w-full overflow-hidden rounded-xl text-left"
                onClick={() => play({ kind: "youtube", videoId: v.id, title: v.title, subtitle: v.channelTitle })}
                aria-label={`Guarda: ${v.title}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.thumb} alt="" className="aspect-video w-full object-cover transition group-hover:scale-[1.03]" loading="lazy" />
                <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/30 group-hover:opacity-100"><Play size={40} fill="currentColor" /></span>
                {v.live ? (
                  <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-red-600 px-1.5 py-0.5 text-[0.75em] font-bold text-white"><Radio size={12} /> IN DIRETTA</span>
                ) : v.duration ? (
                  <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 text-[0.78em] font-semibold tabular-nums text-white">{v.duration}</span>
                ) : null}
              </button>
              <div className="pt-2">
                <div className="line-clamp-2 font-medium leading-snug">{v.title}</div>
                <div className="mt-1 text-[0.85em] text-muted">
                  {v.channelTitle}
                  {v.views !== null && ` · ${compact.format(v.views)} visualizzazioni`}
                  {v.date && ` · ${timeAgo(v.date)}`}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {result && !result.videos.length && !result.channels.length && !busy && <p className="text-muted">Nessun risultato. Prova con altre parole.</p>}

      {result?.next && (
        <button className="btn self-center" onClick={onMore} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ChevronDown size={16} />} Altri risultati
        </button>
      )}
    </section>
  );
}

function ChannelCard({ c, wide }: { c: FoundChannel; wide: boolean }) {
  const { state, update } = useHub();
  const { play } = usePlayer();
  const followed = state.media.channels.some((x) => x.channelId === c.channelId);
  const [open, setOpen] = useState(false);
  const [vids, setVids] = useState<Video[] | null>(null);
  const [err, setErr] = useState("");

  const follow = () => {
    if (followed) return;
    update((s) => ({
      ...s,
      media: { ...s.media, ytHidden: (s.media.ytHidden ?? []).filter((x) => x !== c.channelId), channels: [...s.media.channels, { id: newId(), channelId: c.channelId, title: c.title, thumb: c.thumb }] },
    }));
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
  };
  const toggleVideos = async () => {
    setOpen((o) => !o);
    if (vids || open) return;
    try {
      setVids(await getJson<Video[]>(`/api/youtube/videos?channelId=${c.channelId}`));
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className={`flex shrink-0 snap-start flex-col gap-2 rounded-2xl bg-background p-3 ${wide ? "" : "w-[min(18rem,80vw)]"}`}>
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {c.thumb ? <img src={c.thumb} alt="" width={52} height={52} className="h-13 w-13 shrink-0 rounded-full" /> : <span className="h-13 w-13 shrink-0 rounded-full bg-hover" />}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{c.title}</div>
          <div className="text-[0.82em] text-muted">
            {c.subscribers !== null ? `${compact.format(c.subscribers)} iscritti` : "Canale"}
            {c.videos !== null && ` · ${compact.format(c.videos)} video`}
          </div>
        </div>
      </div>
      {c.description && <p className="line-clamp-2 text-[0.85em] text-muted">{c.description}</p>}
      <div className="mt-auto flex gap-2">
        <button className={`btn flex-1 ${followed ? "" : "btn-primary"}`} onClick={follow} disabled={followed} aria-label={followed ? `Segui già ${c.title}` : `Segui ${c.title}`}>
          {followed ? <><Check size={16} /> Segui già</> : <><Plus size={16} /> Segui</>}
        </button>
        <button className="btn" onClick={toggleVideos} aria-expanded={open}>Video</button>
      </div>
      {open && (
        <div className="flex flex-col gap-1">
          {err && <p className="text-[0.85em] text-critical">{err}</p>}
          {!vids && !err && <p className="text-[0.85em] text-muted">Carico…</p>}
          {vids?.slice(0, 6).map((v) => (
            <button key={v.id} className="flex items-center gap-2 rounded-lg p-1 text-left hover:bg-hover" onClick={() => play({ kind: "youtube", videoId: v.id, title: v.title, subtitle: c.title })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v.thumb} alt="" className="aspect-video w-20 shrink-0 rounded-md object-cover" loading="lazy" />
              <span className="line-clamp-2 text-[0.85em]">{v.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
