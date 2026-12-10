"use client";

import { useState } from "react";
import { useMedia } from "./useMedia";
import { PLAYER_HINT, useMarkVisit, YouTubeTab } from "./tabs";

export default function VideoPage() {
  const [refresh, setRefresh] = useState(0);
  const media = useMedia(refresh);
  const since = useMarkVisit();
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[1.8em] font-semibold">Video</h1>
        <button className="btn py-1" onClick={() => setRefresh((r) => r + 1)} disabled={media.loading}>{media.loading ? "Aggiorno…" : "Aggiorna"}</button>
      </header>
      <p className="text-muted">{PLAYER_HINT}</p>
      <YouTubeTab media={media} since={since} />
    </div>
  );
}
