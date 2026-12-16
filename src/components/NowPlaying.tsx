"use client";

import { Headphones, Music, Pause, Play, Radio, TvMinimalPlay } from "lucide-react";
import { toggleMedia, useMediaPaused, usePlayer } from "@/lib/player";
import { controls, useSpotify } from "@/lib/spotify";

/** Nella barra in alto: cosa sta suonando, con pausa/play. Un clic sul titolo apre il lettore. */
export default function NowPlaying() {
  const { item, reveal } = usePlayer();
  const sp = useSpotify();
  const mediaPaused = useMediaPaused();
  if (!item) return null;

  const isSpotify = item.kind === "spotify" && sp.connected;
  const title = isSpotify && sp.track ? sp.track.name : item.title;
  const sub = isSpotify && sp.track ? sp.track.artists : item.kind === "audio" && item.live ? "In diretta" : item.subtitle ?? "";
  const canToggle = isSpotify || item.kind === "audio";
  const playing = isSpotify ? !sp.paused : item.kind === "audio" ? !mediaPaused : true;
  const Icon = item.kind === "youtube" ? TvMinimalPlay : item.kind === "spotify" ? Music : item.kind === "audio" && item.live ? Radio : Headphones;
  const tone = item.kind === "spotify" ? "#1DB954" : item.kind === "youtube" ? "#ff4d4d" : item.kind === "audio" && item.live ? "#f04a24" : "#a78bfa";
  const art = isSpotify ? sp.track?.image : item.kind === "audio" ? item.artwork : null;

  return (
    <div className="now-playing hub-pop flex h-9 max-w-[min(22rem,38vw)] items-center gap-2 rounded-full pl-1 pr-1.5" style={{ ["--tone" as string]: tone }} data-playing={playing || undefined}>
      <button onClick={reveal} className="flex min-w-0 flex-1 items-center gap-2 text-left" title="Apri il lettore" aria-label={`In riproduzione: ${title}. Apri il lettore`}>
        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--tone) 22%, transparent)", color: "var(--tone)" }}>
          {art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art} alt="" className="now-playing-art h-full w-full object-cover" />
          ) : (
            <Icon size={15} />
          )}
        </span>
        <span className="now-playing-eq" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <span className="min-w-0 leading-tight">
          <span key={title} className="now-playing-title block truncate text-[0.82em] font-semibold text-frame-fg">{title}</span>
          {sub && <span className="block truncate text-[0.7em] text-frame-muted">{sub}</span>}
        </span>
      </button>
      {canToggle && (
        <button
          onClick={() => (isSpotify ? void controls.current?.toggle() : toggleMedia())}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90"
          style={{ background: "var(--tone)", color: "#0b0b0c" }}
          aria-label={playing ? "Pausa" : "Riproduci"}
          title={playing ? "Pausa" : "Riproduci"}
        >
          {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
        </button>
      )}
    </div>
  );
}
