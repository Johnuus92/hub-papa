"use client";

import { useState } from "react";
import SpotifyLibrary from "@/components/spotify/SpotifyLibrary";
import { useMedia } from "@/components/media/useMedia";
import { PodcastTab, SpotifyTab, useMarkVisit } from "@/components/media/tabs";
import AudiobooksTab from "@/components/media/AudiobooksTab";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { Segmented } from "@m/ui/kit";

type Tab = "podcast" | "audiolibri" | "spotify";

/** Podcast, audiolibri e Spotify: si ascoltano nel lettore in basso, anche a schermo bloccato. */
export default function Listen({ route }: { route: Route }) {
  const [tab, setTab] = useState<Tab>(route.query.tab === "spotify" ? "spotify" : route.query.tab === "audiolibri" ? "audiolibri" : "podcast");
  const [refresh, setRefresh] = useState(0);
  const media = useMedia(refresh);
  const since = useMarkVisit();
  return (
    <Screen title="Ascolta" large onRefresh={tab === "podcast" ? async () => setRefresh((r) => r + 1) : undefined}
      header={<Segmented value={tab} onChange={setTab} options={[{ value: "podcast", label: "Podcast" }, { value: "audiolibri", label: "Audiolibri" }, { value: "spotify", label: "Spotify" }]} />}>
      <div className="web-page reused px-3 pb-6">
        {tab === "podcast" && <PodcastTab media={media} since={since} />}
        {tab === "audiolibri" && <AudiobooksTab />}
        {tab === "spotify" && (
          <div className="flex flex-col gap-4">
            <SpotifyLibrary />
            <h2 className="t-title3">Contenuti salvati</h2>
            <SpotifyTab />
          </div>
        )}
      </div>
    </Screen>
  );
}
