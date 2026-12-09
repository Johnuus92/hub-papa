"use client";

import { useMemo } from "react";
import { useHub } from "@/lib/store";
import { useMultiJson } from "@/lib/fetcher";
import type { Feed, FeedItem, Video } from "@/lib/feed-types";
import type { PodcastSub, YtChannel } from "@/lib/types";

export interface VideoEntry extends Video {
  channel: YtChannel;
}
export interface EpisodeEntry extends FeedItem {
  podcast: PodcastSub;
}

export function useMedia(refresh = 0) {
  const { state } = useHub();
  const { channels, podcasts } = state.media;

  const vEntries = useMemo(() => channels.map((c) => ({ key: c.id, url: `/api/youtube/videos?channelId=${c.channelId}` })), [channels]);
  const pEntries = useMemo(() => podcasts.map((p) => ({ key: p.id, url: `/api/feed?url=${encodeURIComponent(p.feedUrl)}` })), [podcasts]);
  const v = useMultiJson<Video[]>(vEntries, refresh);
  const p = useMultiJson<Feed>(pEntries, refresh);

  const videos = useMemo(
    () =>
      channels
        .flatMap((c) => (v.results[c.id] ?? []).map((x) => ({ ...x, channel: c })))
        .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
    [channels, v.results],
  );
  const episodes = useMemo(
    () =>
      podcasts
        .flatMap((pod) => (p.results[pod.id]?.items ?? []).filter((i) => i.audio).slice(0, 10).map((i) => ({ ...i, podcast: pod })))
        .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
    [podcasts, p.results],
  );

  return {
    videos,
    episodes,
    loading: v.loading || p.loading,
    errors: { ...v.errors, ...p.errors },
  };
}

export const isNew = (date: string | null, since: number) => !!date && since > 0 && new Date(date).getTime() > since;
