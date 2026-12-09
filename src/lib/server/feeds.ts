import "server-only";
import { cacheLife } from "next/cache";
import { XMLParser } from "fast-xml-parser";
import type { Feed, FeedItem } from "@/lib/feed-types";
import { fetchText } from "./safe-fetch";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  textNodeName: "#text",
  processEntities: true,
  htmlEntities: true,
  isArray: (name) => ["item", "entry", "link", "media:content", "media:thumbnail", "enclosure", "category"].includes(name),
});

type Node = Record<string, unknown> | string | number | undefined | null;

function text(n: Node | Node[]): string {
  if (n == null) return "";
  if (Array.isArray(n)) return text(n[0]);
  if (typeof n === "string" || typeof n === "number") return String(n);
  const t = (n as Record<string, unknown>)["#text"];
  return t == null ? "" : String(t);
}

function stripHtml(html: string, max = 400) {
  const s = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
}

function isoDate(s: string): string | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function firstImg(html: string): string | null {
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? m[1] : null;
}

function attr(n: unknown, a: string): string {
  if (!n) return "";
  const x = Array.isArray(n) ? n[0] : n;
  return typeof x === "object" && x ? String((x as Record<string, unknown>)[a] ?? "") : "";
}

function absolute(href: string, base: string) {
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

export function parseFeed(xml: string, baseUrl: string): Feed {
  const doc = parser.parse(xml) as Record<string, Record<string, unknown>>;

  // RSS 2.0 / RDF
  const channel = (doc.rss?.channel ?? doc["rdf:RDF"]?.channel) as Record<string, unknown> | undefined;
  if (channel) {
    const rawItems = ((channel.item ?? doc["rdf:RDF"]?.item) as Record<string, unknown>[]) ?? [];
    const items: FeedItem[] = rawItems.map((it) => {
      const link = text(it.link as Node);
      const desc = text((it["content:encoded"] ?? it.description) as Node);
      const enc = Array.isArray(it.enclosure) ? (it.enclosure as Record<string, string>[]).find((e) => (e["@type"] ?? "").startsWith("audio") || /\.(mp3|m4a|aac|ogg)(\?|$)/i.test(e["@url"] ?? "")) : undefined;
      const img =
        attr(it["media:thumbnail"], "@url") ||
        attr(it["media:content"], "@url") ||
        attr(it["itunes:image"], "@href") ||
        firstImg(desc);
      return {
        id: text(it.guid as Node) || link || text(it.title as Node),
        title: stripHtml(text(it.title as Node), 300),
        link: absolute(link, baseUrl),
        date: isoDate(text((it.pubDate ?? it["dc:date"]) as Node)),
        summary: stripHtml(text((it.description ?? it["itunes:summary"]) as Node) || desc),
        image: img ? absolute(img, baseUrl) : null,
        audio: enc ? { url: enc["@url"], type: enc["@type"] ?? "audio/mpeg", duration: text(it["itunes:duration"] as Node) || null } : null,
      };
    });
    return {
      title: stripHtml(text(channel.title as Node), 200),
      link: absolute(text(channel.link as Node), baseUrl),
      image: attr(channel["itunes:image"], "@href") || text((channel.image as Record<string, unknown>)?.url as Node) || null,
      items,
    };
  }

  // Atom
  const feed = doc.feed as Record<string, unknown> | undefined;
  if (feed) {
    const entries = (feed.entry as Record<string, unknown>[]) ?? [];
    const altLink = (links: unknown) => {
      const arr = (links as Record<string, string>[]) ?? [];
      const l = arr.find((x) => !x["@rel"] || x["@rel"] === "alternate") ?? arr[0];
      return l?.["@href"] ?? "";
    };
    const items: FeedItem[] = entries.map((e) => {
      const content = text((e.content ?? e.summary) as Node);
      const group = e["media:group"] as Record<string, unknown> | undefined;
      const img = attr(group?.["media:thumbnail"] ?? e["media:thumbnail"], "@url") || firstImg(content);
      const link = altLink(e.link);
      return {
        id: text(e.id as Node) || link,
        title: stripHtml(text(e.title as Node), 300),
        link: absolute(link, baseUrl),
        date: isoDate(text((e.published ?? e.updated) as Node)),
        summary: stripHtml(text((e.summary ?? group?.["media:description"]) as Node) || content),
        image: img ? absolute(img, baseUrl) : null,
        audio: null,
      };
    });
    return { title: stripHtml(text(feed.title as Node), 200), link: absolute(altLink(feed.link), baseUrl), image: null, items };
  }

  throw new Error("Il contenuto non è un feed RSS o Atom");
}

/** Scarica e interpreta un feed. Risultato in cache per qualche minuto. */
export async function getFeed(url: string): Promise<Feed> {
  "use cache";
  cacheLife("minutes");
  const { text: xml, url: finalUrl } = await fetchText(url, "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5");
  const feed = parseFeed(xml, finalUrl);
  feed.items = feed.items
    .filter((i) => i.title)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .slice(0, 60);
  return feed;
}

const COMMON_PATHS = ["/feed", "/rss", "/rss.xml", "/feed.xml", "/atom.xml", "/index.xml", "/feeds/posts/default"];

/** Dato l'indirizzo di un sito (o di un feed), trova il feed RSS/Atom. */
export async function discoverFeed(input: string): Promise<{ feedUrl: string; title: string; siteUrl: string }> {
  const raw = /^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`;
  const { text: body, url, contentType } = await fetchText(raw, "text/html, application/xhtml+xml, application/rss+xml, application/xml;q=0.9");

  const looksXml = /xml|rss|atom/.test(contentType) || /^\s*<\?xml|<rss[\s>]|<feed[\s>]/i.test(body.slice(0, 500));
  if (looksXml) {
    const f = parseFeed(body, url);
    return { feedUrl: url, title: f.title || new URL(url).hostname, siteUrl: f.link || url };
  }

  const title = stripHtml(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "", 120) || new URL(url).hostname;
  const links = [...body.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const candidates = links
    .filter((l) => /rel=["']?alternate/i.test(l) && /(rss|atom)\+xml/i.test(l))
    .map((l) => l.match(/href=["']([^"']+)["']/i)?.[1])
    .filter((h): h is string => !!h)
    .map((h) => absolute(h.replace(/&amp;/g, "&"), url));

  for (const c of [...candidates, ...COMMON_PATHS.map((p) => new URL(p, url).toString())]) {
    try {
      const { text: x, url: fu } = await fetchText(c, "application/rss+xml, application/atom+xml, application/xml");
      const f = parseFeed(x, fu);
      if (f.items.length) return { feedUrl: fu, title: f.title || title, siteUrl: url };
    } catch {
      /* prova il prossimo */
    }
  }
  throw new Error("Non ho trovato un feed RSS su questo sito");
}
