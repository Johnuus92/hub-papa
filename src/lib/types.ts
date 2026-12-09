export type ModuleSize = "piccolo" | "grande";

export interface ModuleSlot {
  id: string; // id del modulo nel registro
  visible: boolean;
  size: ModuleSize;
}

export interface QuickLink {
  id: string;
  label: string;
  url: string;
}

export interface Reminder {
  id: string;
  text: string;
  due: string | null; // ISO date-time locale, es. "2026-12-10T09:30"
  done: boolean;
  notified?: boolean;
}

export type TxnKind = "entrata" | "spesa";

export interface BudgetCategory {
  id: string;
  name: string;
  kind: TxnKind;
  monthlyLimit: number | null; // solo per le spese
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  kind: TxnKind;
  categoryId: string;
  amount: number; // sempre positivo
  note: string;
}

export interface BudgetData {
  categories: BudgetCategory[];
  transactions: Transaction[];
}

export interface NewsSource {
  id: string;
  title: string;
  feedUrl: string;
  siteUrl: string;
  translate: boolean;
}

export interface SavedNews {
  id: string;
  title: string;
  link: string;
  source: string;
  date: string | null;
}

export interface NewsData {
  sources: NewsSource[];
  saved: SavedNews[];
  hidden: string[]; // id degli articoli nascosti
}

export interface YtChannel {
  id: string;
  channelId: string;
  title: string;
  thumb: string | null;
}

export interface PodcastSub {
  id: string;
  title: string;
  author: string;
  feedUrl: string;
  artwork: string | null;
}

export interface SpotifyItem {
  id: string;
  url: string;
  type: string; // show, episode, playlist, album, track, artist
  spotifyId: string;
  title: string;
  thumb: string | null;
}

export interface MediaData {
  channels: YtChannel[];
  podcasts: PodcastSub[];
  spotify: SpotifyItem[];
  lastVisit: number; // ultima apertura della pagina Media
  notifiedUntil: number; // ultime notifiche inviate fino a questa data
}

/** Pesi appresi dai clic: fonti e parole. */
export interface Interests {
  sources: Record<string, number>;
  words: Record<string, number>;
}

export interface WatchSymbol {
  id: string;
  symbol: string; // formato TradingView, es. MIL:ENI, NASDAQ:AAPL
  label: string;
}

export interface MarketsData {
  watchlist: WatchSymbol[];
  lastSymbol: string;
  interval: string;
  style: string; // tipo di grafico TradingView
  studies: string[];
}

export type FontScale = "normale" | "grande" | "molto-grande";
export type Theme = "chiaro" | "scuro";
export type SearchEngine = "google" | "duckduckgo" | "bing";

export interface HubState {
  version: 1;
  layout: ModuleSlot[];
  links: QuickLink[];
  reminders: Reminder[];
  notes: string;
  budget: BudgetData;
  news: NewsData;
  media: MediaData;
  interests: Interests;
  markets: MarketsData;
  settings: {
    theme: Theme;
    fontScale: FontScale;
    searchEngine: SearchEngine;
    userName: string;
  };
  updatedAt: number;
}
