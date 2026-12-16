"use client";

import { useEffect } from "react";
import { accessToken, controls, saveLast, setLive, useSpotify } from "@/lib/spotify";

/* Tipi minimi del Web Playback SDK di Spotify (caricato da sdk.scdn.co). */
interface SdkState {
  paused: boolean;
  position: number;
  duration: number;
  context?: { uri: string | null } | null;
  track_window: { current_track: { uri: string; name: string; artists: { name: string }[]; album: { name: string; images: { url: string }[] } } | null };
}
interface SdkPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(ev: string, cb: (x: never) => void): void;
  togglePlay(): Promise<void>;
  nextTrack(): Promise<void>;
  previousTrack(): Promise<void>;
  seek(ms: number): Promise<void>;
  setVolume(v: number): Promise<void>;
  activateElement(): Promise<void>;
}
declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: { Player: new (o: { name: string; getOAuthToken: (cb: (t: string) => void) => void; volume: number }) => SdkPlayer };
  }
}

const ERRORS: Record<string, string> = {
  initialization_error: "Questo browser non riesce ad avviare il lettore Spotify (prova Chrome, Edge o Firefox).",
  authentication_error: "Accesso a Spotify scaduto: ricollega Spotify.",
  account_error: "Per ascoltare nell'hub serve Spotify Premium.",
  playback_error: "Spotify non riesce a riprodurre questo contenuto.",
};

/** Avvia il lettore Spotify dell'hub (un «dispositivo» chiamato Hub personale) e lo tiene acceso in tutte le pagine. */
export default function SpotifyEngine() {
  const { connected } = useSpotify();

  useEffect(() => {
    if (!connected) return;
    let player: SdkPlayer | null = null;
    let cancelled = false;

    const start = () => {
      if (cancelled || !window.Spotify) return;
      player = new window.Spotify.Player({
        name: "Hub personale",
        volume: 0.8,
        getOAuthToken: (cb) => void accessToken().then((t) => t && cb(t)),
      });
      const p = player;
      p.addListener("ready", (({ device_id }: { device_id: string }) => setLive({ ready: true, deviceId: device_id, error: "" })) as (x: never) => void);
      p.addListener("not_ready", (() => setLive({ ready: false })) as (x: never) => void);
      for (const ev of Object.keys(ERRORS)) p.addListener(ev, (() => setLive({ error: ERRORS[ev] })) as (x: never) => void);
      p.addListener("player_state_changed", ((s: SdkState | null) => {
        if (!s) return;
        const t = s.track_window.current_track;
        // per «Riprendi»: brano, playlist/album e punto in cui era
        if (t) saveLast({ context: s.context?.uri ?? null, uri: t.uri, pos: s.position, name: t.name, artists: t.artists.map((a) => a.name).join(", "), at: Date.now() });
        setLive({
          paused: s.paused,
          position: s.position,
          duration: s.duration,
          at: Date.now(),
          error: "",
          track: t ? { uri: t.uri, name: t.name, artists: t.artists.map((a) => a.name).join(", "), album: t.album.name, image: t.album.images.at(-1)?.url ?? t.album.images[0]?.url ?? null } : null,
        });
      }) as (x: never) => void);
      controls.current = {
        toggle: () => p.togglePlay(),
        next: () => p.nextTrack(),
        prev: () => p.previousTrack(),
        seek: (ms) => p.seek(ms),
        volume: async (v) => {
          await p.setVolume(v);
          setLive({ volume: v });
        },
        activate: () => void p.activateElement().catch(() => {}),
      };
      void p.connect();
    };

    // i browser chiedono un clic prima di far partire l'audio: il primo clic sbloccato vale per Spotify
    const unlock = () => controls.current?.activate();
    document.addEventListener("click", unlock, { once: true });

    if (window.Spotify) start();
    else {
      window.onSpotifyWebPlaybackSDKReady = start;
      if (!document.getElementById("spotify-sdk")) {
        const s = document.createElement("script");
        s.id = "spotify-sdk";
        s.src = "https://sdk.scdn.co/spotify-player.js";
        s.async = true;
        document.body.appendChild(s);
      }
    }
    return () => {
      cancelled = true;
      document.removeEventListener("click", unlock);
      player?.disconnect();
      controls.current = null;
      setLive({ ready: false, deviceId: null });
    };
  }, [connected]);

  return null;
}
