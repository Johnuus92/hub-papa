"use client";

import Link from "next/link";
import { useHub } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { timeAgo } from "@/lib/fetcher";
import { isNew, useMedia } from "@/components/media/useMedia";
import LiveRadios from "@/components/radio/LiveRadios";

export default function Novita() {
  const { state } = useHub();
  const { play } = usePlayer();
  const { videos, episodes, loading } = useMedia();
  const since = state.media.lastVisit;
  const { channels, podcasts, spotify } = state.media;

  const noMedia = channels.length + podcasts.length + spotify.length === 0;
  if (noMedia && !state.radio.favs.length)
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-muted">Aggiungi i canali YouTube, i podcast, i contenuti Spotify e le radio che segui.</p>
        <div className="flex gap-2"><Link href="/video" className="btn btn-primary">Aggiungi video</Link><Link href="/ascolta" className="btn">Audio</Link><Link href="/radio" className="btn">Radio</Link></div>
      </div>
    );

  const mixed = [
    ...videos.slice(0, 8).map((v) => ({
      key: "v" + v.id, date: v.date, title: v.title, who: v.channel.title, thumb: v.thumb, icon: "▶",
      onPlay: () => play({ kind: "youtube", videoId: v.id, title: v.title, subtitle: v.channel.title }),
    })),
    ...episodes.slice(0, 8).map((e) => ({
      key: "p" + e.podcast.id + e.id, date: e.date, title: e.title, who: e.podcast.title, thumb: e.image ?? e.podcast.artwork, icon: "🎧",
      onPlay: () => play({ kind: "audio", url: e.audio!.url, title: e.title, subtitle: e.podcast.title, artwork: e.image ?? e.podcast.artwork }),
    })),
  ]
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .slice(0, 6);
  const nuovi = [...videos, ...episodes].filter((x) => isNew(x.date, since)).length;

  return (
    <div className="@container flex flex-col gap-3">
      {nuovi > 0 && <p className="font-semibold text-primary">{nuovi} {nuovi === 1 ? "novità" : "novità"} dall&apos;ultima visita</p>}
      {loading && mixed.length === 0 && <p className="text-muted">Carico…</p>}
      {!noMedia && <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4">
        {mixed.map((m) => (
          <li key={m.key}>
            <button onClick={m.onPlay} className="flex w-full items-center gap-3 rounded-lg border border-line p-2 text-left hover:bg-hover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {m.thumb ? <img src={m.thumb} alt="" className="h-14 w-24 shrink-0 rounded-md object-cover" /> : <span className="h-14 w-24 shrink-0 rounded-md bg-hover" />}
              <span className="min-w-0">
                <span className="line-clamp-2 font-medium">{m.icon} {m.title}</span>
                <span className="block truncate text-[0.85em] text-muted">{m.who} · {timeAgo(m.date)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>}
      <LiveRadios />
      <div className="flex flex-wrap gap-2"><Link href="/video" className="btn">Tutti i video</Link><Link href="/ascolta" className="btn">Audio</Link><Link href="/radio" className="btn">Radio</Link></div>
    </div>
  );
}
