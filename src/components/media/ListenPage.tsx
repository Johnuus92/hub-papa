"use client";

import { useState } from "react";
import { useMedia } from "./useMedia";
import { PLAYER_HINT, PodcastTab, SpotifyTab, useMarkVisit } from "./tabs";
import AudiobooksTab from "./AudiobooksTab";

type Tab = "podcast" | "audiolibri" | "spotify";

export default function ListenPage() {
  const [tab, setTab] = useState<Tab>("podcast");
  const [refresh, setRefresh] = useState(0);
  const media = useMedia(refresh);
  const since = useMarkVisit();
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[1.8em] font-semibold">Podcast e audiolibri</h1>
        <div className="flex flex-wrap gap-2" role="tablist">
          {([["podcast", "Podcast"], ["audiolibri", "Audiolibri"], ["spotify", "Spotify"]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? "chip-active" : ""}`} onClick={() => setTab(k)}>{l}</button>
          ))}
          {tab === "podcast" && (
            <button className="btn py-1" onClick={() => setRefresh((r) => r + 1)} disabled={media.loading}>{media.loading ? "Aggiorno…" : "Aggiorna"}</button>
          )}
        </div>
      </header>
      <p className="text-muted">{PLAYER_HINT}</p>
      {tab === "podcast" && <PodcastTab media={media} since={since} />}
      {tab === "audiolibri" && <AudiobooksTab />}
      {tab === "spotify" && <SpotifyTab />}
    </div>
  );
}
