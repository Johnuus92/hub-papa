"use client";

import { useState } from "react";
import { usePlayer } from "@/lib/player";

const SPEEDS = [1, 1.25, 1.5, 2];

/** Lettore fisso in basso a destra, visibile in tutte le pagine. Ridotto a icona continua a suonare. */
export default function PlayerDock() {
  const { item, close } = usePlayer();
  const [mini, setMini] = useState(false);
  const [big, setBig] = useState(false);
  const [speed, setSpeed] = useState(1);

  if (!item) return null;

  const width = big ? "min(720px, calc(100vw - 2rem))" : "min(420px, calc(100vw - 2rem))";
  const kindLabel = item.kind === "youtube" ? "Video" : item.kind === "spotify" ? "Spotify" : "Podcast";

  return (
    <aside
      aria-label="Lettore"
      className="fixed bottom-4 right-4 z-40 overflow-hidden rounded-xl border border-line bg-surface shadow-2xl"
      style={{ width }}
    >
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-[0.75em] uppercase tracking-wide text-muted">{kindLabel}</div>
          <div className="truncate font-medium" title={item.title}>{item.title}</div>
        </div>
        {item.kind !== "audio" && (
          <button className="btn-icon" onClick={() => setBig((b) => !b)} aria-label={big ? "Rimpicciolisci" : "Ingrandisci"} title={big ? "Rimpicciolisci" : "Ingrandisci"}>
            {big ? "⤡" : "⤢"}
          </button>
        )}
        <button className="btn-icon" onClick={() => setMini((m) => !m)} aria-label={mini ? "Mostra lettore" : "Riduci lettore"} title={mini ? "Mostra" : "Riduci"}>
          {mini ? "▴" : "▾"}
        </button>
        <button className="btn-icon" onClick={close} aria-label="Chiudi lettore" title="Chiudi">✕</button>
      </div>

      {/* Il contenuto resta montato anche da ridotto, così la riproduzione non si interrompe */}
      <div style={mini ? { height: 0, overflow: "hidden" } : undefined}>
        {item.kind === "youtube" && (
          <div className="relative w-full" style={{ aspectRatio: "16 / 9" }}>
            <iframe
              key={item.videoId}
              className="absolute inset-0 h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1&rel=0&hl=it&cc_lang_pref=it`}
              title={item.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        )}
        {item.kind === "spotify" && (
          <iframe
            key={item.spotifyId}
            src={`https://open.spotify.com/embed/${item.type}/${item.spotifyId}?utm_source=generator`}
            title={item.title}
            width="100%"
            height={item.type === "track" || item.type === "episode" ? 152 : big ? 452 : 352}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className="block border-0"
          />
        )}
        {item.kind === "audio" && (
          <div className="flex flex-col gap-2 p-3">
            <div className="flex items-center gap-3">
              {item.artwork && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.artwork} alt="" width={56} height={56} className="rounded-md" />
              )}
              <div className="min-w-0 text-[0.9em] text-muted">{item.subtitle}</div>
            </div>
            <audio
              key={item.url}
              src={item.url}
              controls
              autoPlay
              className="w-full"
              ref={(el) => {
                if (el) el.playbackRate = speed;
              }}
            />
            <div className="flex items-center gap-1 text-[0.9em]">
              <span className="mr-1 text-muted">Velocità</span>
              {SPEEDS.map((s) => (
                <button key={s} className={`chip py-0.5 ${speed === s ? "chip-active" : ""}`} onClick={() => setSpeed(s)}>
                  {s.toLocaleString("it-IT")}×
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
