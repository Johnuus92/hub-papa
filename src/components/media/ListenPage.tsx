"use client";

import { useEffect, useState } from "react";
import SpotifyLibrary from "@/components/spotify/SpotifyLibrary";
import { useMedia } from "./useMedia";
import { PLAYER_HINT, PodcastTab, SpotifyTab, useMarkVisit } from "./tabs";
import AudiobooksTab from "./AudiobooksTab";

type Tab = "podcast" | "audiolibri" | "spotify";

export default function ListenPage() {
  const [tab, setTab] = useState<Tab>("podcast");
  const [refresh, setRefresh] = useState(0);
  const media = useMedia(refresh);
  const since = useMarkVisit();
  useEffect(() => {
    // ritorno dal collegamento di Spotify: si apre la scheda giusta
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura dell'indirizzo al primo caricamento
    if (new URLSearchParams(window.location.search).get("tab") === "spotify") setTab("spotify");
  }, []);
  return (
    <div className="page flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">Podcast e audiolibri</h1>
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
      {tab === "spotify" && (
        <>
          <SpotifyLibrary />
          <h2 className="mt-2 text-[1.1em] font-semibold">Contenuti salvati</h2>
          <SpotifyTab />
        </>
      )}
    </div>
  );
}
