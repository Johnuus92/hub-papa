/**
 * «Cosa sta andando in onda» di una radio: molti flussi Shoutcast/Icecast mandano, se richiesto con
 * l'intestazione Icy-MetaData, il titolo corrente (StreamTitle) ogni N byte. Si legge solo il primo
 * blocco e si chiude subito la connessione, quindi la richiesta dura pochi secondi.
 */
export interface NowPlaying {
  title?: string; // brano o programma in onda
  program?: string; // programma dal palinsesto pubblicato
  since?: string; // inizio del programma (HH:MM)
  host?: string; // conduttori
  next?: string; // programma successivo
  station?: string; // nome dichiarato dal flusso
  show?: string; // descrizione del flusso (spesso il palinsesto o lo slogan)
}

const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$|\[?f[cd])/i;

function clean(s: string | null | undefined) {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t && !/^(-|unknown|n\/a|null|undefined|no ?desc(ription)?|no ?title|no ?name|untitled|stream|live|on ?air)$/i.test(t) ? t.slice(0, 200) : undefined;
}

async function readIcy(url: string): Promise<NowPlaying> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(url, { headers: { "Icy-MetaData": "1", "User-Agent": "HubPersonale/1.0 (radio now playing)" }, signal: ctl.signal, redirect: "follow" });
    if (!r.ok || !r.body) throw new Error(String(r.status));
    const base: NowPlaying = { station: clean(r.headers.get("icy-name")), show: clean(r.headers.get("icy-description")) };
    const metaint = Number(r.headers.get("icy-metaint"));
    if (!metaint || metaint > 512 * 1024) return base;
    const reader = r.body.getReader();
    const chunks: Uint8Array[] = [];
    let have = 0;
    const need = metaint + 1 + 255 * 16;
    while (have < need) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      have += value.length;
      if (have > metaint) {
        const all = new Uint8Array(have);
        let o = 0;
        for (const c of chunks) {
          all.set(c, o);
          o += c.length;
        }
        const len = all[metaint] * 16;
        if (have >= metaint + 1 + len) {
          void reader.cancel().catch(() => {});
          const meta = new TextDecoder("utf-8").decode(all.slice(metaint + 1, metaint + 1 + len)).replace(/\0+$/, "");
          const title = clean(meta.match(/StreamTitle='(.*?)';/)?.[1]);
          return { ...base, ...(title ? { title } : {}) };
        }
      }
    }
    void reader.cancel().catch(() => {});
    return base;
  } finally {
    clearTimeout(timer);
    ctl.abort();
  }
}

export async function nowPlaying(input: string): Promise<NowPlaying> {
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    throw new Error("Indirizzo non valido");
  }
  if (!/^https?:$/.test(u.protocol) || PRIVATE.test(u.hostname)) throw new Error("Indirizzo non valido");
  if (/\.m3u8(\?|$)/i.test(u.pathname)) return readHls(u.toString()).catch(() => ({}));
  // il server può usare anche http (qui non c'è il blocco del browser): si prova prima com'è, poi l'altra variante
  const alt = new URL(u);
  alt.protocol = u.protocol === "https:" ? "http:" : "https:";
  try {
    return await readIcy(u.toString());
  } catch {
    return await readIcy(alt.toString()).catch(() => ({}));
  }
}

/* ---------- HLS: titolo dai metadati ID3 dentro i segmenti audio (se la radio li mette) ---------- */

async function text(url: string, ms = 5000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { "User-Agent": "HubPersonale/1.0 (radio now playing)" } });
  if (!r.ok) throw new Error(String(r.status));
  return { body: await r.text(), url: r.url || url };
}

/** Testo di un frame ID3v2 (TIT2, TPE1…): primo byte = codifica. */
function frameText(b: Uint8Array): string {
  const enc = b[0];
  const data = b.slice(1);
  if (enc === 1 || enc === 2) return new TextDecoder(enc === 1 ? "utf-16" : "utf-16be").decode(data).replace(/\0/g, "").trim();
  return new TextDecoder(enc === 3 ? "utf-8" : "latin1").decode(data).replace(/\0/g, "").trim();
}

/** Legge i frame di testo da tutti i tag ID3 presenti nei dati. */
export function id3Texts(buf: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i + 10 < buf.length; i++) {
    if (buf[i] !== 0x49 || buf[i + 1] !== 0x44 || buf[i + 2] !== 0x33) continue; // «ID3»
    const ver = buf[i + 3];
    const size = ((buf[i + 6] & 0x7f) << 21) | ((buf[i + 7] & 0x7f) << 14) | ((buf[i + 8] & 0x7f) << 7) | (buf[i + 9] & 0x7f);
    let p = i + 10;
    const end = Math.min(buf.length, p + size);
    while (p + 10 <= end) {
      const id = String.fromCharCode(buf[p], buf[p + 1], buf[p + 2], buf[p + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const fs = ver === 4 ? ((buf[p + 4] & 0x7f) << 21) | ((buf[p + 5] & 0x7f) << 14) | ((buf[p + 6] & 0x7f) << 7) | (buf[p + 7] & 0x7f) : (buf[p + 4] << 24) | (buf[p + 5] << 16) | (buf[p + 6] << 8) | buf[p + 7];
      if (fs <= 0 || p + 10 + fs > end) break;
      if (id.startsWith("T") && id !== "TXXX") {
        const v = frameText(buf.slice(p + 10, p + 10 + fs));
        if (v) out[id] = v;
      }
      p += 10 + fs;
    }
    i = end - 1;
  }
  return out;
}

async function readHls(url: string): Promise<NowPlaying> {
  let { body, url: base } = await text(url);
  // playlist principale: si scende nella prima variante
  if (/#EXT-X-STREAM-INF/.test(body)) {
    const v = body.split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("#"));
    if (!v) return {};
    ({ body, url: base } = await text(new URL(v, base).toString()));
  }
  const segs = body.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const last = segs[segs.length - 1];
  if (!last) return {};
  // alcune radio scrivono il titolo direttamente nella playlist: #EXTINF:10,title="…" oppure #EXTINF:10,Artista - Titolo
  const inf = [...body.matchAll(/#EXTINF:[^,]*,(.*)$/gm)].pop()?.[1] ?? "";
  const infTitle = clean(inf.match(/title="([^"]+)"/)?.[1] ?? (/[a-z]/i.test(inf) && !/=/.test(inf) ? inf : ""));
  if (infTitle) return { title: infTitle };
  const r = await fetch(new URL(last, base).toString(), { signal: AbortSignal.timeout(6000), headers: { "User-Agent": "HubPersonale/1.0 (radio now playing)" } });
  if (!r.ok) return {};
  const buf = new Uint8Array(await r.arrayBuffer());
  const tags = id3Texts(buf.slice(0, 256 * 1024));
  const title = clean([tags.TPE1, tags.TIT2].filter(Boolean).join(" - ")) ?? clean(tags.TIT1);
  return title ? { title } : {};
}
