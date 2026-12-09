import type { HubState, QuickLink } from "./types";

export const DEFAULT_LINKS: QuickLink[] = [
  { id: "fineco", label: "Fineco", url: "https://www.finecobank.com/it/online/" },
  { id: "investing", label: "Investing", url: "https://it.investing.com/" },
  { id: "borsaitaliana", label: "Borsa Italiana", url: "https://www.borsaitaliana.it/" },
  { id: "yahoo", label: "Yahoo Finance", url: "https://finance.yahoo.com/" },
  { id: "bloomberg", label: "Bloomberg", url: "https://www.bloomberg.com/" },
  { id: "reuters", label: "Reuters", url: "https://www.reuters.com/markets/" },
  { id: "cnbc", label: "CNBC", url: "https://www.cnbc.com/" },
  { id: "sole24ore", label: "Il Sole 24 Ore", url: "https://www.ilsole24ore.com/" },
  { id: "youtube", label: "YouTube", url: "https://www.youtube.com/" },
  { id: "spotify", label: "Spotify", url: "https://open.spotify.com/" },
];

export const DEFAULT_STATE: HubState = {
  version: 1,
  layout: [
    { id: "orologio", visible: true, size: "grande" },
    { id: "ricerca", visible: true, size: "grande" },
    { id: "link", visible: true, size: "grande" },
    { id: "promemoria", visible: true, size: "piccolo" },
    { id: "calcolatrice", visible: true, size: "piccolo" },
    { id: "note", visible: true, size: "piccolo" },
  ],
  links: DEFAULT_LINKS,
  reminders: [],
  notes: "",
  settings: {
    theme: "chiaro",
    fontScale: "grande",
    searchEngine: "google",
    userName: "",
  },
  updatedAt: 0,
};

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
