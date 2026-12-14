import "server-only";
import { fetchText } from "./safe-fetch";

/**
 * I link del feed di Google News (news.google.com/rss/articles/…) non portano direttamente all'articolo:
 * la pagina di Google contiene una firma con cui la stessa pagina chiede a Google l'indirizzo originale.
 * Qui si fa lo stesso passaggio per aprire l'articolo nel lettore dell'hub.
 * Se Google cambia il meccanismo si restituisce null e l'articolo si apre sul sito di Google News.
 */
export function isGoogleNews(url: string) {
  try {
    const u = new URL(url);
    return u.hostname === "news.google.com" && /\/(rss\/)?articles\//.test(u.pathname);
  } catch {
    return false;
  }
}

export async function resolveGoogleNews(url: string): Promise<string | null> {
  const id = new URL(url).pathname.split("/").pop();
  if (!id) return null;
  const { text } = await fetchText(`https://news.google.com/articles/${id}`, "text/html");
  const sg = /data-n-a-sg="([^"]+)"/.exec(text)?.[1];
  const ts = /data-n-a-ts="([^"]+)"/.exec(text)?.[1];
  if (!sg || !ts) return null;
  const inner = JSON.stringify([
    "garturlreq",
    [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
    id,
    Number(ts),
    sg,
  ]);
  const body = new URLSearchParams({ "f.req": JSON.stringify([[["Fbv4je", inner, null, "generic"]]]) });
  const r = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body,
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) return null;
  const out = await r.text();
  const m = /\\"garturlres\\",\\"(https?:[^"\\]+)\\"/.exec(out);
  return m ? m[1].replace(/\\u003d/g, "=").replace(/\\u0026/g, "&") : null;
}
