"use client";

import { CircleCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { disconnectSpotify, spotifyMe, switchSpotifyAccount, useSpotify } from "@/lib/spotify";

/** Con chi si è collegati a Spotify, più «Cambia account» e «Scollega». */
export default function SpotifyAccount() {
  const s = useSpotify();
  const [me, setMe] = useState<{ name: string; email: string; product: string } | null>(null);
  useEffect(() => {
    if (s.connected) void spotifyMe().then(setMe);
  }, [s.connected]);
  if (!s.connected) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[0.92em]">
      <span>
        <CircleCheck size={16} className="mr-1 inline align-[-3px] text-green-600" />Spotify: <b>{me?.name ?? "collegato"}</b>
        {me?.email ? ` (${me.email})` : ""}
        {me && me.product !== "premium" ? " · non Premium: solo anteprime" : ""}
        {s.ready ? " · lettore pronto" : ""}
      </span>
      <button className="btn py-1" onClick={() => switchSpotifyAccount()}>Cambia account</button>
      <button className="btn py-1" onClick={disconnectSpotify}>Scollega</button>
    </div>
  );
}
