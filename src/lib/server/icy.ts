/**
 * «Cosa sta andando in onda» di una radio: molti flussi Shoutcast/Icecast mandano, se richiesto con
 * l'intestazione Icy-MetaData, il titolo corrente (StreamTitle) ogni N byte. Si legge solo il primo
 * blocco e si chiude subito la connessione, quindi la richiesta dura pochi secondi.
 */
export interface NowPlaying {
  title?: string; // brano o programma in onda
  station?: string; // nome dichiarato dal flusso
  show?: string; // descrizione del flusso (spesso il palinsesto o lo slogan)
}

const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$|\[?f[cd])/i;

function clean(s: string | null | undefined) {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t && !/^(-|unknown|n\/a|null|undefined)$/i.test(t) ? t.slice(0, 200) : undefined;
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
  if (/\.m3u8(\?|$)/i.test(u.pathname)) return {}; // HLS: niente titolo nel flusso
  // il server può usare anche http (qui non c'è il blocco del browser): si prova prima com'è, poi l'altra variante
  const alt = new URL(u);
  alt.protocol = u.protocol === "https:" ? "http:" : "https:";
  try {
    return await readIcy(u.toString());
  } catch {
    return await readIcy(alt.toString()).catch(() => ({}));
  }
}
