import "server-only";
import { cacheLife } from "next/cache";
import { fetchText } from "./safe-fetch";

/** Audiolibri gratuiti e legali di LibriVox (opere di pubblico dominio lette da volontari, anche in italiano). */
const API = "https://librivox.org/api/feed/audiobooks/";

export interface Chapter { title: string; url: string; seconds: number }
export interface Book {
  id: string;
  title: string;
  author: string;
  language: string;
  description: string;
  totalTime: string;
  cover: string | null;
  chapters: Chapter[];
}

interface RawBook {
  id: string;
  title: string;
  description?: string;
  language?: string;
  totaltime?: string;
  url_iarchive?: string;
  authors?: { first_name?: string; last_name?: string }[];
  sections?: { title?: string; listen_url?: string; playtime?: string; section_number?: string }[];
}

const https = (u: string) => u.replace(/^http:\/\//, "https://");
const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();

function toBook(b: RawBook, withChapters: boolean): Book {
  const ident = b.url_iarchive?.match(/archive\.org\/details\/([^/?#]+)/)?.[1];
  return {
    id: String(b.id),
    title: strip(b.title ?? ""),
    author: (b.authors ?? []).map((a) => [a.first_name, a.last_name].filter(Boolean).join(" ")).join(", "),
    language: b.language ?? "",
    description: strip(b.description ?? "").slice(0, 600),
    totalTime: b.totaltime ?? "",
    cover: ident ? `https://archive.org/services/img/${ident}` : null,
    chapters: withChapters
      ? (b.sections ?? [])
          .filter((s) => s.listen_url)
          .sort((a, c) => Number(a.section_number) - Number(c.section_number))
          .map((s, i) => ({ title: strip(s.title ?? "") || `Capitolo ${i + 1}`, url: https(s.listen_url!), seconds: Number(s.playtime) || 0 }))
      : [],
  };
}

async function query(params: Record<string, string>): Promise<RawBook[]> {
  const qs = new URLSearchParams({ format: "json", ...params });
  try {
    const { text } = await fetchText(`${API}?${qs}`, "application/json");
    const d = JSON.parse(text) as { books?: RawBook[] | Record<string, RawBook> };
    return Array.isArray(d.books) ? d.books : d.books ? Object.values(d.books) : [];
  } catch {
    return []; // LibriVox risponde con errore quando non trova nulla
  }
}

/** Cerca per titolo (anche iniziale) e per cognome dell'autore. */
export async function searchBooks(q: string): Promise<Book[]> {
  "use cache";
  cacheLife("days");
  const term = q.trim();
  const [byTitle, byAuthor] = await Promise.all([
    query({ title: `^${term}`, limit: "30", fields: "{id,title,description,language,totaltime,url_iarchive,authors}" }),
    query({ author: term.split(/\s+/).pop() ?? term, limit: "30", fields: "{id,title,description,language,totaltime,url_iarchive,authors}" }),
  ]);
  const seen = new Set<string>();
  return [...byTitle, ...byAuthor]
    .filter((b) => !seen.has(String(b.id)) && seen.add(String(b.id)))
    .map((b) => toBook(b, false));
}

export async function getBook(id: string): Promise<Book> {
  "use cache";
  cacheLife("days");
  if (!/^\d+$/.test(id)) throw new Error("Id non valido");
  const [b] = await query({ id, extended: "1" });
  if (!b) throw new Error("Audiolibro non trovato");
  return toBook(b, true);
}
