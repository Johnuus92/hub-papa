import "server-only";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { fetchText } from "./safe-fetch";
import { isGoogleNews, resolveGoogleNews } from "./google-news";

export type Block =
  | { t: "h" | "p" | "li" | "quote"; text: string }
  | { t: "img"; src: string; alt: string };

export interface Article {
  url: string;
  title: string;
  byline: string;
  siteName: string;
  lang: string;
  published: string;
  image: string;
  blocks: Block[];
  words: number;
}

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function absolute(src: string, base: string) {
  try {
    const u = new URL(src, base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

/** Trasforma l'HTML estratto in blocchi semplici: nessun HTML arriva al browser, solo testo e immagini. */
function toBlocks(root: Element, base: string): Block[] {
  const out: Block[] = [];
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        const text = clean(child.textContent);
        if (text) out.push({ t: "h", text });
      } else if (tag === "p") {
        const imgs = Array.from(child.querySelectorAll("img"));
        imgs.forEach((i) => {
          const src = absolute(i.getAttribute("src") ?? "", base);
          if (src) out.push({ t: "img", src, alt: clean(i.getAttribute("alt")) });
        });
        const text = clean(child.textContent);
        if (text) out.push({ t: "p", text });
      } else if (tag === "li") {
        const text = clean(child.textContent);
        if (text) out.push({ t: "li", text });
      } else if (tag === "blockquote") {
        const text = clean(child.textContent);
        if (text) out.push({ t: "quote", text });
      } else if (tag === "img") {
        const src = absolute(child.getAttribute("src") ?? "", base);
        if (src) out.push({ t: "img", src, alt: clean(child.getAttribute("alt")) });
      } else if (tag === "pre") {
        const text = (child.textContent ?? "").trim();
        if (text) out.push({ t: "p", text });
      } else if (tag === "figcaption") {
        const text = clean(child.textContent);
        if (text) out.push({ t: "quote", text });
      } else if (["script", "style", "noscript", "iframe", "form", "button", "svg"].includes(tag)) {
        continue;
      } else if (child.children.length) {
        walk(child);
      } else {
        const text = clean(child.textContent);
        if (text.length > 40) out.push({ t: "p", text });
      }
    }
  };
  walk(root);
  // via i doppioni consecutivi
  return out.filter((b, i) => i === 0 || JSON.stringify(b) !== JSON.stringify(out[i - 1])).slice(0, 400);
}

function meta(doc: Document, ...names: string[]) {
  for (const n of names) {
    const v = doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.getAttribute("content");
    if (v) return clean(v);
  }
  return "";
}

export function extractArticle(html: string, url: string): Article {
  const { document } = parseHTML(html);
  const doc = document as unknown as Document;
  const siteName = meta(doc, "og:site_name", "application-name") || new URL(url).hostname.replace(/^www\./, "");
  const image = absolute(meta(doc, "og:image", "twitter:image"), url);
  const published = meta(doc, "article:published_time", "og:published_time", "date", "pubdate");
  const lang = clean(doc.documentElement?.getAttribute("lang")).slice(0, 2).toLowerCase();

  const parsed = new Readability(doc, { charThreshold: 300 }).parse();
  if (!parsed?.content) throw new Error("Non riesco a estrarre il testo di questo articolo");
  const { document: inner } = parseHTML(`<!doctype html><html><body><div id="r">${parsed.content}</div></body></html>`);
  const root = inner.getElementById("r") as unknown as Element;
  const blocks = toBlocks(root, url);
  if (!blocks.some((b) => b.t === "p")) throw new Error("L'articolo non contiene testo leggibile (forse è a pagamento)");
  const words = blocks.reduce((n, b) => n + ("text" in b ? b.text.split(" ").length : 0), 0);
  return {
    url,
    title: clean(parsed.title) || meta(doc, "og:title"),
    byline: clean(parsed.byline),
    siteName: clean(parsed.siteName) || siteName,
    lang: (parsed.lang ?? lang ?? "").slice(0, 2).toLowerCase(),
    published,
    image,
    blocks,
    words,
  };
}

export async function getArticle(raw: string): Promise<Article> {
  // link di Google News: prima si trova l'indirizzo dell'articolo vero
  if (isGoogleNews(raw)) raw = (await resolveGoogleNews(raw).catch(() => null)) ?? raw;
  const { text, url, contentType } = await fetchText(raw, "text/html,application/xhtml+xml");
  if (contentType && !/html|xml/i.test(contentType)) throw new Error("Il collegamento non porta a una pagina web");
  return extractArticle(text, url);
}
