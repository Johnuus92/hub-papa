"use client";

import { useState } from "react";
import { useMedia } from "@/components/media/useMedia";
import { useMarkVisit, YouTubeTab } from "@/components/media/tabs";
import Screen from "@m/ui/Screen";

/** Video dei canali YouTube seguiti: si guardano nel lettore dell'app, che resta attivo cambiando sezione. */
export default function Videos() {
  const [refresh, setRefresh] = useState(0);
  const media = useMedia(refresh);
  const since = useMarkVisit();
  return (
    <Screen title="Video" large onRefresh={async () => setRefresh((r) => r + 1)}>
      <p className="px-4 pb-3 t-sub text-ios-label2">Tocca un video: si apre nel lettore in basso e continua mentre usi le altre sezioni. Trascina in giù per aggiornare.</p>
      <div className="web-page reused px-3 pb-6"><YouTubeTab media={media} since={since} /></div>
    </Screen>
  );
}
