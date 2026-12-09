/** Tipi condivisi tra server e browser per feed, video e podcast. */

export interface FeedItem {
  id: string;
  title: string;
  link: string;
  date: string | null; // ISO
  summary: string;
  image: string | null;
  audio: { url: string; type: string; duration: string | null } | null;
}

export interface Feed {
  title: string;
  link: string;
  image: string | null;
  items: FeedItem[];
}

export interface Video {
  id: string;
  title: string;
  date: string | null;
  thumb: string;
}

export interface ChannelInfo {
  channelId: string;
  title: string;
  thumb: string | null;
}

export interface PodcastResult {
  title: string;
  author: string;
  feedUrl: string;
  artwork: string | null;
}

export interface ApiError {
  error: string;
}
