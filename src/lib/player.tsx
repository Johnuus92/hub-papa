"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export type PlayerItem =
  | { kind: "youtube"; videoId: string; title: string; subtitle?: string }
  | { kind: "spotify"; type: string; spotifyId: string; title: string; subtitle?: string }
  | { kind: "audio"; url: string; title: string; subtitle?: string; artwork?: string | null };

interface PlayerCtx {
  item: PlayerItem | null;
  play: (item: PlayerItem) => void;
  close: () => void;
}

const Ctx = createContext<PlayerCtx | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<PlayerItem | null>(null);
  const play = useCallback((i: PlayerItem) => setItem(i), []);
  const close = useCallback(() => setItem(null), []);
  return <Ctx.Provider value={{ item, play, close }}>{children}</Ctx.Provider>;
}

export function usePlayer() {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePlayer va usato dentro PlayerProvider");
  return c;
}

/** Riconosce un link Spotify: open.spotify.com/{tipo}/{id} (anche con /intl-it/). */
export function parseSpotifyUrl(raw: string): { type: string; id: string; url: string } | null {
  const m = raw.trim().match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(show|episode|playlist|album|track|artist)\/([A-Za-z0-9]{10,})/);
  return m ? { type: m[1], id: m[2], url: `https://open.spotify.com/${m[1]}/${m[2]}` } : null;
}
