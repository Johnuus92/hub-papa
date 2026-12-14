"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type PlayerItem =
  | { kind: "youtube"; videoId: string; title: string; subtitle?: string }
  | { kind: "spotify"; type: string; spotifyId: string; title: string; subtitle?: string }
  | { kind: "audio"; url: string; title: string; subtitle?: string; artwork?: string | null; book?: BookPlay; live?: boolean; alts?: string[] };

/** Audiolibro in riproduzione: capitoli, capitolo attuale e punto da cui ripartire. */
export interface BookPlay {
  id: string; // id in libreria
  title: string;
  author: string;
  artwork: string | null;
  chapters: { title: string; url: string }[];
  index: number;
  start: number; // secondi
}

/** Elemento del lettore per un capitolo di un audiolibro. */
export function bookItem(book: BookPlay): PlayerItem {
  const ch = book.chapters[book.index];
  return {
    kind: "audio",
    url: ch.url,
    title: book.title,
    subtitle: [/^capitolo\s*\d+$/i.test(ch.title) ? "" : ch.title, `Capitolo ${book.index + 1} di ${book.chapters.length}`, book.author].filter(Boolean).join(" · "),
    artwork: book.artwork,
    book,
  };
}

interface PlayerCtx {
  item: PlayerItem | null;
  play: (item: PlayerItem) => void;
  close: () => void;
}

const Ctx = createContext<PlayerCtx | null>(null);
const KEY = "hub:lettore";

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<PlayerItem | null>(null);
  // se la pagina si ricarica da sola (per esempio dopo un aggiornamento del sito) il lettore riparte da dove era
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as PlayerItem | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ripristino dopo il ricaricamento
      if (saved) setItem(saved);
    } catch {
      /* niente da ripristinare */
    }
  }, []);
  const play = useCallback((i: PlayerItem) => {
    setItem(i);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(i));
    } catch {
      /* spazio pieno */
    }
  }, []);
  const close = useCallback(() => {
    setItem(null);
    sessionStorage.removeItem(KEY);
  }, []);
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
