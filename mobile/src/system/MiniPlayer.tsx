"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward, X, Radio, Headphones, ExternalLink } from "lucide-react";
import { bindMedia, bookItem, toggleMedia, useMediaPaused, usePlayer, type BookPlay } from "@/lib/player";
import { bindVolume } from "@/lib/volume";
import { useHub } from "@/lib/store";
import LiveAudio from "@/components/LiveAudio";

const SPEEDS = [1, 1.25, 1.5, 2];

/**
 * Lettore in stile Musica di iOS: una barra sopra le schede mentre suona, che si apre a tutto schermo
 * toccandola e si richiude trascinandola in giù. L'audio (o il video) resta sempre lo stesso elemento,
 * così la riproduzione non si interrompe mai cambiando schermata. Comandi anche dalla schermata bloccata.
 */
export default function MiniPlayer() {
  const { item, close, play } = usePlayer();
  const { update } = useHub();
  const [full, setFull] = useState(false);
  const [dy, setDy] = useState(0);
  const drag = useRef<number | null>(null);
  const paused = useMediaPaused();
  const audio = useRef<HTMLAudioElement | null>(null);
  const [time, setTime] = useState({ cur: 0, dur: 0 });
  const [speed, setSpeed] = useState(1);
  const lastSave = useRef(0);
  const book = item?.kind === "audio" ? item.book : undefined;

  const saveProgress = useCallback(
    (b: BookPlay, position: number, force = false) => {
      if (!force && Date.now() - lastSave.current < 10_000) return;
      lastSave.current = Date.now();
      update((s) => ({
        ...s,
        media: { ...s.media, audiobooks: s.media.audiobooks.map((a) => (a.id === b.id ? { ...a, chapter: b.index, position: Math.floor(position), updatedAt: Date.now() } : a)) },
      }));
    },
    [update],
  );
  const goChapter = useCallback(
    (b: BookPlay, index: number) => {
      if (index < 0 || index >= b.chapters.length) return;
      const next = { ...b, index, start: 0 };
      saveProgress(next, 0, true);
      play(bookItem(next));
    },
    [play, saveProgress],
  );

  // comandi sulla schermata bloccata e nel Centro di Controllo
  useEffect(() => {
    if (!item || !("mediaSession" in navigator)) return;
    const art = item.kind === "audio" && item.artwork ? [{ src: item.artwork, sizes: "512x512" }] : item.kind === "youtube" ? [{ src: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`, sizes: "480x360" }] : [{ src: "/app-512.png", sizes: "512x512" }];
    navigator.mediaSession.metadata = new MediaMetadata({ title: item.title, artist: item.subtitle ?? "Hub personale", artwork: art });
    const ms = navigator.mediaSession;
    const el = () => audio.current;
    ms.setActionHandler("play", () => void el()?.play());
    ms.setActionHandler("pause", () => el()?.pause());
    if (item.kind === "audio" && !item.live) {
      ms.setActionHandler("seekbackward", () => el() && (el()!.currentTime -= 15));
      ms.setActionHandler("seekforward", () => el() && (el()!.currentTime += 30));
      ms.setActionHandler("seekto", (d) => el() && d.seekTime != null && (el()!.currentTime = d.seekTime));
    }
    if (book) {
      ms.setActionHandler("previoustrack", () => goChapter(book, book.index - 1));
      ms.setActionHandler("nexttrack", () => goChapter(book, book.index + 1));
    }
    return () => {
      for (const a of ["play", "pause", "seekbackward", "seekforward", "seekto", "previoustrack", "nexttrack"] as MediaSessionAction[]) {
        try {
          ms.setActionHandler(a, null);
        } catch {
          /* non supportata */
        }
      }
    };
  }, [item, book, goChapter]);

  useEffect(() => {
    if (!item) setFull(false);
  }, [item]);

  if (!item) return null;
  const isAudio = item.kind === "audio";
  const live = isAudio && item.live;
  const art = isAudio ? item.artwork : item.kind === "youtube" ? `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg` : null;
  const kind = item.kind === "youtube" ? "Video" : item.kind === "spotify" ? "Spotify" : book ? "Audiolibro" : live ? "Radio" : "Podcast";
  const pct = time.dur ? (time.cur / time.dur) * 100 : 0;
  const skip = (s: number) => {
    if (audio.current) audio.current.currentTime = Math.max(0, audio.current.currentTime + s);
  };

  return (
    <>
      {/* barra ridotta sopra le schede */}
      <div
        className="fixed inset-x-2 z-[70] flex h-14 items-center gap-3 rounded-[14px] bg-[var(--ios-bar)] px-2 shadow-[0_4px_24px_rgb(0_0_0/0.14)] backdrop-blur-2xl"
        style={{ bottom: "calc(var(--tabbar-h) + 6px)", opacity: full ? 0 : 1, transition: "opacity 0.2s" }}
      >
        <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setFull(true)} aria-label={`Apri il lettore: ${item.title}`}>
          {item.kind === "youtube" ? (
            <span className="h-10 w-[72px] shrink-0" />
          ) : art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ios-fill text-ios-label2">{live ? <Radio size={20} /> : <Headphones size={20} />}</span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate t-sub font-medium">{item.title}</span>
            <span className="block truncate t-foot text-ios-label2">{live ? "In diretta" : (item.subtitle ?? kind)}</span>
          </span>
        </button>
        {isAudio && (
          <button className="tap flex h-10 w-10 items-center justify-center" onClick={toggleMedia} aria-label={paused ? "Riproduci" : "Pausa"}>
            {paused ? <Play size={24} fill="currentColor" /> : <Pause size={24} fill="currentColor" />}
          </button>
        )}
        <button className="tap flex h-10 w-9 items-center justify-center text-ios-label2" onClick={close} aria-label="Chiudi il lettore">
          <X size={22} />
        </button>
        {isAudio && !live && <span className="absolute inset-x-3 bottom-0 h-[2px] overflow-hidden rounded-full"><span className="block h-full bg-ios-label2" style={{ width: `${pct}%` }} /></span>}
      </div>

      {/* lettore a tutto schermo */}
      <div
        className="fixed inset-0 z-[260] flex flex-col bg-ios-bg"
        style={{ transform: full ? `translateY(${dy}px)` : "translateY(105%)", transition: drag.current !== null ? "none" : "transform 0.5s var(--ios-ease)", borderRadius: dy > 0 ? 24 : 0 }}
        aria-hidden={!full}
      >
        <div
          className="flex shrink-0 items-center justify-between px-4 pb-2"
          style={{ paddingTop: "calc(var(--safe-top) + 8px)" }}
          onTouchStart={(e) => (drag.current = e.touches[0].clientY)}
          onTouchMove={(e) => drag.current !== null && setDy(Math.max(0, e.touches[0].clientY - drag.current))}
          onTouchEnd={() => {
            drag.current = null;
            if (dy > 110) setFull(false);
            setDy(0);
          }}
        >
          <button className="tap flex h-10 w-10 items-center justify-center" onClick={() => setFull(false)} aria-label="Riduci il lettore">
            <ChevronDown size={30} />
          </button>
          <div className="grabber" />
          <span className="w-10 text-center t-foot font-semibold uppercase text-ios-label2">{kind}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-[calc(var(--safe-bottom)+24px)]">
          {item.kind === "youtube" ? (
            <div className="mt-2 w-full" style={{ aspectRatio: "16 / 9" }} />
          ) : item.kind === "spotify" ? (
            <div className="mt-2 overflow-hidden rounded-xl">
              <iframe
                key={item.spotifyId}
                src={`https://open.spotify.com/embed/${item.type === "liked" ? "track" : item.type}/${item.spotifyId}?utm_source=generator`}
                title={item.title}
                width="100%"
                height={item.type === "track" || item.type === "episode" ? 152 : 380}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                className="block border-0"
              />
            </div>
          ) : (
            <div className="mx-auto mt-4 aspect-square w-full max-w-[340px] overflow-hidden rounded-2xl bg-ios-fill shadow-[0_20px_60px_-20px_rgb(0_0_0/0.45)]" style={{ transform: paused && !live ? "scale(0.86)" : "none", transition: "transform 0.5s var(--ios-ease)" }}>
              {art ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={art} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-ios-label3">{live ? <Radio size={96} /> : <Headphones size={96} />}</span>
              )}
            </div>
          )}
          <div className="mt-6">
            <div className="t-title3 line-clamp-2">{item.title}</div>
            {item.subtitle && <div className="mt-0.5 t-callout text-ios-label2 line-clamp-2">{item.subtitle}</div>}
          </div>

          {isAudio && !live && (
            <div className="mt-5">
              <input
                type="range"
                min={0}
                max={time.dur || 1}
                step={1}
                value={time.cur}
                onChange={(e) => audio.current && (audio.current.currentTime = Number(e.target.value))}
                className="w-full accent-[var(--ios-label)]"
                aria-label="Posizione"
              />
              <div className="flex justify-between t-cap text-ios-label2">
                <span>{fmt(time.cur)}</span>
                <span>-{fmt(Math.max(0, time.dur - time.cur))}</span>
              </div>
            </div>
          )}

          {isAudio && (
            <div className="mt-4 flex items-center justify-around">
              {book ? (
                <button className="tap disabled:opacity-30" disabled={book.index === 0} onClick={() => goChapter(book, book.index - 1)} aria-label="Capitolo precedente">
                  <SkipBack size={34} fill="currentColor" />
                </button>
              ) : !live ? (
                <button className="tap" onClick={() => skip(-15)} aria-label="Indietro di 15 secondi">
                  <RotateCcw size={34} />
                </button>
              ) : (
                <span />
              )}
              <button className="tap flex h-20 w-20 items-center justify-center" onClick={toggleMedia} aria-label={paused ? "Riproduci" : "Pausa"}>
                {paused ? <Play size={54} fill="currentColor" /> : <Pause size={54} fill="currentColor" />}
              </button>
              {book ? (
                <button className="tap disabled:opacity-30" disabled={book.index >= book.chapters.length - 1} onClick={() => goChapter(book, book.index + 1)} aria-label="Capitolo successivo">
                  <SkipForward size={34} fill="currentColor" />
                </button>
              ) : !live ? (
                <button className="tap" onClick={() => skip(30)} aria-label="Avanti di 30 secondi">
                  <RotateCw size={34} />
                </button>
              ) : (
                <span />
              )}
            </div>
          )}

          {isAudio && !live && (
            <div className="mt-6 flex items-center justify-center gap-2">
              {SPEEDS.map((s) => (
                <button key={s} onClick={() => setSpeed(s)} className={`rounded-full px-3 py-1 t-sub font-semibold ${speed === s ? "bg-ios-label text-ios-bg" : "bg-ios-fill"}`}>
                  {s.toLocaleString("it-IT")}×
                </button>
              ))}
            </div>
          )}
          {book && (
            <label className="relative mt-5 flex items-center justify-between rounded-xl bg-ios-cell px-4 py-3">
              <span>Capitolo</span>
              <span className="truncate pl-4 text-ios-label2">
                {book.index + 1} di {book.chapters.length}
              </span>
              <select className="absolute inset-0 opacity-0" value={book.index} onChange={(e) => goChapter(book, Number(e.target.value))} aria-label="Scegli il capitolo">
                {book.chapters.map((c, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {c.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {live && (
            <div className="mt-6 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ios-red px-3 py-1 t-foot font-bold text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> IN DIRETTA
              </span>
            </div>
          )}
          {item.kind === "spotify" && (
            <a href={`https://open.spotify.com/${item.type === "liked" ? "collection/tracks" : `${item.type}/${item.spotifyId}`}`} target="_blank" rel="noreferrer" className="btn-filled mt-6 !bg-[#1db954]">
              <ExternalLink size={18} /> Apri nell&apos;app Spotify
            </a>
          )}
          {item.kind === "spotify" && <p className="mt-2 text-center t-foot text-ios-label2">Qui si sentono brani interi solo se in Safari sei entrato su Spotify; altrimenti anteprime di 30 secondi. Nell&apos;app Spotify li senti sempre interi.</p>}
        </div>
      </div>

      {/* l'elemento che suona davvero: sempre montato, si sposta tra barra e schermo intero */}
      {item.kind === "youtube" && (
        <div
          className="fixed z-[271] overflow-hidden bg-black"
          style={
            full
              ? { left: 24, right: 24, top: "calc(var(--safe-top) + 64px)", aspectRatio: "16 / 9", borderRadius: 12, transform: `translateY(${dy}px)`, transition: "all 0.45s var(--ios-ease)" }
              : { left: 16, width: 72, height: 40, bottom: "calc(var(--tabbar-h) + 14px)", borderRadius: 6, zIndex: 71, transition: "all 0.45s var(--ios-ease)" }
          }
        >
          <iframe
            key={item.videoId}
            className="absolute inset-0 h-full w-full"
            style={{ pointerEvents: full ? "auto" : "none" }}
            src={`https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1&playsinline=1&rel=0&hl=it&cc_lang_pref=it`}
            title={item.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        </div>
      )}
      {isAudio && !live && (
        <audio
          key={item.url}
          src={item.url}
          autoPlay
          playsInline
          ref={(el) => {
            audio.current = el;
            bindVolume(el);
            bindMedia(el);
            if (el) el.playbackRate = speed;
          }}
          onLoadedMetadata={(e) => {
            if (book?.start) e.currentTarget.currentTime = book.start;
            setTime({ cur: e.currentTarget.currentTime, dur: e.currentTarget.duration || 0 });
          }}
          onTimeUpdate={(e) => {
            setTime({ cur: e.currentTarget.currentTime, dur: e.currentTarget.duration || 0 });
            if (book) saveProgress(book, e.currentTarget.currentTime);
          }}
          onPause={(e) => book && saveProgress(book, e.currentTarget.currentTime, true)}
          onEnded={() => book && goChapter(book, book.index + 1)}
          className="hidden"
        />
      )}
      {live && (
        <div
          className="hidden"
          ref={(el) => {
            if (el) setTimeout(() => (audio.current = el.querySelector("audio")), 0);
          }}
        >
          <LiveAudio url={item.url} alts={item.alts} />
        </div>
      )}
    </>
  );
}

function fmt(s: number) {
  if (!isFinite(s)) return "0:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m)) + ":" + String(sec).padStart(2, "0");
}
