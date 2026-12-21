"use client";

import LiveAudio from "./LiveAudio";
import { bindVolume } from "@/lib/volume";

import { useEffect, useRef, useState } from "react";
import { bindMedia, bookItem, usePlayer, type BookPlay } from "@/lib/player";
import { useHub } from "@/lib/store";
import { controls, useSpotify } from "@/lib/spotify";
import SpotifyPlayer from "./spotify/SpotifyPlayer";

const SPEEDS = [1, 1.25, 1.5, 2];

/** Lettore fisso in basso a destra, visibile in tutte le pagine. Ridotto a icona continua a suonare. */
export default function PlayerDock() {
  const { item, close, play, mini, setMini, flash } = usePlayer();
  const { update } = useHub();
  const lastSave = useRef(0);
  const [big, setBig] = useState(false);
  const [speed, setSpeed] = useState(1);
  const spotify = useSpotify();
  const [embed, setEmbed] = useState(false); // con Spotify collegato si può tornare al lettore incorporato

  // se il lettore si chiude o passa a un video/podcast, Spotify si mette in pausa
  const isSpotify = item?.kind === "spotify";
  const wasSpotify = useRef(false);
  useEffect(() => {
    if (wasSpotify.current && !isSpotify && !spotify.paused) void controls.current?.toggle();
    wasSpotify.current = isSpotify;
  }, [isSpotify, spotify.paused]);

  if (!item) return null;

  const width = big ? "min(720px, calc(100vw - 2rem))" : "min(420px, calc(100vw - 2rem))";
  const kindLabel = item.kind === "youtube" ? "Video" : item.kind === "spotify" ? "Spotify" : item.book ? "Audiolibro" : item.live ? "Radio" : "Podcast";
  const book = item.kind === "audio" ? item.book : undefined;

  // Salva il punto di ascolto dell'audiolibro (al massimo ogni 10 secondi, e in pausa)
  const saveProgress = (b: BookPlay, position: number, force = false) => {
    if (!force && Date.now() - lastSave.current < 10_000) return;
    lastSave.current = Date.now();
    update((s) => ({
      ...s,
      media: {
        ...s.media,
        audiobooks: s.media.audiobooks.map((a) => (a.id === b.id ? { ...a, chapter: b.index, position: Math.floor(position), updatedAt: Date.now() } : a)),
      },
    }));
  };
  const goChapter = (b: BookPlay, index: number) => {
    if (index < 0 || index >= b.chapters.length) return;
    const next = { ...b, index, start: 0 };
    saveProgress(next, 0, true);
    play(bookItem(next));
  };

  return (
    <aside
      aria-label="Lettore"
      className="player-dock fixed bottom-4 right-4 z-40 overflow-hidden rounded-2xl border border-line bg-background shadow-[var(--shadow-popover)]"
      style={{ width }}
    >
      {/* lampo quando lo si apre dalla barra in alto (senza rimontare il lettore) */}
      {flash > 0 && <span key={flash} className="player-dock-flash pointer-events-none absolute inset-0 z-10 rounded-2xl" aria-hidden />}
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
        <button className="btn-icon" onClick={() => setMini(!mini)} aria-label={mini ? "Mostra lettore" : "Riduci lettore"} title={mini ? "Mostra" : "Riduci"}>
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
        {item.kind === "spotify" && spotify.connected && !embed && (
          <>
            <SpotifyPlayer type={item.type} id={item.spotifyId} />
            <div className="border-t border-line px-3 py-1.5 text-right text-[0.78em]">
              <button className="text-muted underline" onClick={() => setEmbed(true)}>Usa il lettore incorporato</button>
            </div>
          </>
        )}
        {item.kind === "spotify" && (!spotify.connected || embed) && (
          <iframe
            key={item.spotifyId}
            src={`https://open.spotify.com/embed/${item.type === "liked" ? "track" : item.type}/${item.spotifyId}?utm_source=generator`}
            title={item.title}
            width="100%"
            height={item.type === "track" || item.type === "liked" || item.type === "episode" ? 152 : big ? 452 : 352}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className="block border-0"
          />
        )}
        {item.kind === "spotify" && (!spotify.connected || embed) && <SpotifyHelp type={item.type === "liked" ? "track" : item.type} id={item.spotifyId} />}
        {item.kind === "audio" && (
          <div className="flex flex-col gap-2 p-3">
            <div className="flex items-center gap-3">
              {item.artwork && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.artwork} alt="" width={56} height={56} className="rounded-md" />
              )}
              <div className="min-w-0 text-[0.9em] text-muted">{item.subtitle}</div>
            </div>
            {item.live ? (
              <LiveAudio url={item.url} alts={item.alts} />
            ) : (
            <audio
              key={item.url}
              src={item.url}
              controls
              autoPlay
              className="w-full"
              ref={(el) => {
                bindVolume(el);
                bindMedia(el);
                if (el && !item.live) el.playbackRate = speed;
              }}
              onLoadedMetadata={(e) => {
                if (book?.start) e.currentTarget.currentTime = book.start;
              }}
              onTimeUpdate={(e) => book && saveProgress(book, e.currentTarget.currentTime)}
              onPause={(e) => book && saveProgress(book, e.currentTarget.currentTime, true)}
              onEnded={() => book && goChapter(book, book.index + 1)}
            />
            )}
            {book && (
              <div className="flex items-center gap-2 text-[0.9em]">
                <button className="btn py-0.5" onClick={() => goChapter(book, book.index - 1)} disabled={book.index === 0} aria-label="Capitolo precedente">⏮</button>
                <select
                  className="input min-w-0 flex-1 py-1"
                  value={book.index}
                  onChange={(e) => goChapter(book, Number(e.target.value))}
                  aria-label="Capitolo"
                >
                  {book.chapters.map((c, i) => (
                    <option key={i} value={i}>{i + 1}. {c.title}</option>
                  ))}
                </select>
                <button className="btn py-0.5" onClick={() => goChapter(book, book.index + 1)} disabled={book.index >= book.chapters.length - 1} aria-label="Capitolo successivo">⏭</button>
              </div>
            )}
            {item.live ? (
              <p className="flex items-center gap-2 text-[0.85em] text-muted">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[0.85em] font-bold text-white">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> IN DIRETTA
                </span>
                Continua mentre navighi nell&apos;hub.
              </p>
            ) : (
            <div className="flex items-center gap-1 text-[0.9em]">
              <span className="mr-1 text-muted">Velocità</span>
              {SPEEDS.map((s) => (
                <button key={s} className={`chip py-0.5 ${speed === s ? "chip-active" : ""}`} onClick={() => setSpeed(s)}>
                  {s.toLocaleString("it-IT")}×
                </button>
              ))}
            </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

/**
 * Spotify fa ascoltare i brani interi nel lettore incorporato solo se in questo browser si è entrati su Spotify
 * (e il browser non blocca i cookie di spotify.com). Altrimenti sono anteprime di 30 secondi.
 */
function SpotifyHelp({ type, id }: { type: string; id: string }) {
  const [open, setOpen] = useState(false);
  const login = () => {
    window.open("https://accounts.spotify.com/it/login?continue=https%3A%2F%2Fopen.spotify.com%2F", "spotify-login", "width=480,height=720");
  };
  return (
    <div className="border-t border-line px-3 py-2 text-[0.85em]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button className="underline" onClick={() => setOpen((o) => !o)}>Senti solo 30 secondi?</button>
        <a className="underline" href="/impostazioni#spotify">Collega Spotify Premium all&apos;hub</a>
        <a className="underline" href={`spotify:${type}:${id}`}>Apri nell&apos;app Spotify</a>
      </div>
      {open && (
        <ol className="mt-2 list-decimal pl-5 text-muted">
          <li>
            <button className="font-semibold text-foreground underline" onClick={login}>Accedi a Spotify</button> in questo browser (anche con l&apos;account gratuito), poi chiudi la finestrella.
          </li>
          <li>Se usi Chrome: Impostazioni › Privacy › Cookie di terze parti › «Siti autorizzati» › aggiungi <b>[*.]spotify.com</b>.</li>
          <li>Ricarica la pagina dell&apos;hub e premi di nuovo play.</li>
        </ol>
      )}
    </div>
  );
}
