import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 HubPersonale/1.0";
const MAX_BYTES = 4 * 1024 * 1024;

function isPrivateIp(ip: string) {
  if (ip.includes(":")) {
    const l = ip.toLowerCase();
    return l === "::1" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:127.") || l === "::";
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 || a === 127 || a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/** Valida un URL pubblico http(s): niente indirizzi locali o di rete interna. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("Indirizzo non valido");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Sono ammessi solo indirizzi http o https");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Indirizzo non ammesso");
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((r) => r.address);
  if (ips.some(isPrivateIp)) throw new Error("Indirizzo non ammesso");
  return u;
}

/** Scarica testo da un URL pubblico, con timeout e limite di dimensione. Segue fino a 5 redirect controllandoli. */
export async function fetchText(raw: string, accept = "*/*"): Promise<{ text: string; url: string; contentType: string }> {
  let url = (await assertPublicUrl(raw)).toString();
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "it-IT,it;q=0.9,en;q=0.8" },
      redirect: "manual",
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = (await assertPublicUrl(new URL(res.headers.get("location")!, url).toString())).toString();
      continue;
    }
    if (!res.ok) throw new Error(`Il sito ha risposto con errore ${res.status}`);
    const reader = res.body?.getReader();
    if (!reader) return { text: "", url, contentType: res.headers.get("content-type") ?? "" };
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const buf = Buffer.concat(chunks);
    const contentType = res.headers.get("content-type") ?? "";
    return { text: decode(buf, contentType), url, contentType };
  }
  throw new Error("Troppi reindirizzamenti");
}

/** Decodifica rispettando il charset dichiarato (header o <meta>), con UTF-8 come predefinito. */
function decode(buf: Buffer, contentType: string): string {
  const head = buf.subarray(0, 4096).toString("latin1");
  const cs =
    /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ??
    /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] ??
    /<\?xml[^>]+encoding=["']([\w-]+)/i.exec(head)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(cs.toLowerCase()).decode(buf);
  } catch {
    return buf.toString("utf8");
  }
}
