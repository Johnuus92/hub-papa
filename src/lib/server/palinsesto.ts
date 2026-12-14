/**
 * Programma in onda secondo il palinsesto pubblicato (myradioonline.it, pagine pubbliche «/<radio>/palinsesto»),
 * per le radio che nel flusso non dicono cosa stanno trasmettendo. Si legge la pagina del giorno,
 * si prende la voce con l'orario più recente già iniziata. Pagina in memoria per un'ora.
 */
export interface OnAir {
  show: string;
  since: string; // HH:MM
  host?: string;
  next?: string; // «11:05 Due di denari»
}

const BASE = "https://myradioonline.it";
// nomi dell'archivio radio → pagina del palinsesto (dove il nome non basta)
const SLUGS: [RegExp, string][] = [
  [/^radio ?24\b/, "radio24"],
  [/^rtl ?102/, "rtl-102-5"],
  [/^rai ?radio ?1\b|^radio ?1 rai|^radio1\b/, "rai-radio-1"],
  [/^rai ?radio ?2\b|^radio ?2\b/, "rai-radio-2"],
  [/^rai ?radio ?3\b|^radio ?3\b/, "rai-radio-3"],
  [/^radio ?deejay/, "radio-deejay"],
  [/^radio ?105/, "radio-105"],
  [/^virgin ?radio/, "virgin-radio"],
  [/^radio ?capital/, "radio-capital"],
  [/^radio ?monte ?carlo|^rmc\b/, "radio-monte-carlo"],
  [/^rds\b/, "rds"],
  [/^radio ?italia\b/, "radio-italia"],
  [/^radio ?kiss ?kiss/, "radio-kiss-kiss"],
  [/^m2o\b/, "m2o"],
  [/^radio ?radicale/, "radio-radicale"],
];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function candidates(name: string): string[] {
  const n = norm(name);
  const known = SLUGS.find(([re]) => re.test(n))?.[1];
  const words = n.split(" ");
  return [...new Set([known, words.join("-"), words.slice(0, 2).join("-"), words.slice(0, 2).join("")].filter((x): x is string => !!x))].slice(0, 3);
}

const pages = new Map<string, { at: number; html: string | null }>();
async function page(slug: string): Promise<string | null> {
  const hit = pages.get(slug);
  if (hit && Date.now() - hit.at < 3600_000) return hit.html;
  let html: string | null = null;
  try {
    const r = await fetch(`${BASE}/${slug}/palinsesto`, { signal: AbortSignal.timeout(6000), headers: { "User-Agent": "HubPersonale/1.0 (radio now playing)", Accept: "text/html" } });
    if (r.ok) html = await r.text();
  } catch {
    html = null;
  }
  pages.set(slug, { at: Date.now(), html });
  return html;
}

function toText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|li|p|div|h\d|tr)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Voci «HH:MM - Titolo» del giorno indicato (DD.MM.YYYY), con il conduttore se c'è («con …»). */
export function parseDay(html: string, ddmmyyyy: string): { time: string; title: string; host?: string }[] {
  const lines = toText(html);
  const out: { time: string; title: string; host?: string }[] = [];
  let inDay = !/\d{2}\.\d{2}\.\d{4}/.test(lines.join(" ")); // pagina senza date: un giorno solo
  for (const l of lines) {
    const d = l.match(/(\d{2}\.\d{2}\.\d{4})/);
    if (d && !/^\d{2}:\d{2}/.test(l)) {
      if (inDay && out.length && d[1] !== ddmmyyyy) break;
      inDay = d[1] === ddmmyyyy;
      continue;
    }
    if (!inDay) continue;
    const m = l.match(/^(\d{1,2}[:.]\d{2})\s*[-–]\s*(.+)$/);
    if (m) {
      const title = m[2].replace(/\s*-\s*LIVE\s*$/i, "").trim();
      if (title) out.push({ time: m[1].replace(".", ":").padStart(5, "0"), title });
    } else if (out.length && /^con\s+/i.test(l) && !out[out.length - 1].host) out[out.length - 1].host = l.replace(/^con\s+/i, "").slice(0, 120);
  }
  return out;
}

/** Programma in onda adesso (ora italiana). I notiziari brevi (GR) valgono solo nei primi 10 minuti. */
export function pickNow(list: { time: string; title: string; host?: string }[], hhmm: string): OnAir | null {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const now = m(hhmm);
  const started = list.filter((e) => m(e.time) <= now);
  if (!started.length) return null;
  let cur = started[started.length - 1];
  const isNews = (t: string) => /^(gr|giornale radio|notiziario|tg)\b/i.test(t);
  if (isNews(cur.title) && now - m(cur.time) >= 10) {
    const prev = [...started].reverse().find((e) => !isNews(e.title));
    if (prev) cur = prev;
  }
  const after = list.find((e) => m(e.time) > now && !isNews(e.title));
  return { show: cur.title, since: cur.time, ...(cur.host ? { host: cur.host } : {}), ...(after ? { next: `${after.time} ${after.title}` } : {}) };
}

export async function onAir(stationName: string): Promise<OnAir | null> {
  const now = new Date();
  const parts = Object.fromEntries(new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  const day = `${parts.day}.${parts.month}.${parts.year}`;
  const hhmm = `${parts.hour}:${parts.minute}`;
  for (const slug of candidates(stationName)) {
    const html = await page(slug);
    if (!html) continue;
    const list = parseDay(html, day);
    if (list.length) return pickNow(list, hhmm);
  }
  return null;
}
