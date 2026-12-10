import "server-only";
import { gameDay, pickOfDay } from "@/lib/games/daily";
import { LUOGHI } from "@/lib/games/luoghi";
import { CANZONI } from "@/lib/games/canzoni";

const UA = "HubPersonale/1.0 (giochi del giorno)";
const MAX = 6 * 1024 * 1024;

/** Giorno richiesto: formato valido e non nel futuro (niente sbirciatine alle partite di domani). */
export function dayParam(req: Request): string {
  const d = new URL(req.url).searchParams.get("day") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("Giorno non valido");
  if (d > gameDay()) throw new Error("Questa partita non è ancora disponibile");
  return d;
}

async function bytes(url: string, accept: string) {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: accept }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Risorsa non disponibile (${r.status})`);
  const len = Number(r.headers.get("content-length") ?? 0);
  if (len > MAX) throw new Error("File troppo grande");
  const buf = await r.arrayBuffer();
  if (buf.byteLength > MAX) throw new Error("File troppo grande");
  return { buf, type: r.headers.get("content-type") ?? "application/octet-stream" };
}

/** Foto del luogo del giorno, dalla voce di Wikipedia (larghezza ~1200 px). */
export async function photoOfDay(day: string) {
  const place = pickOfDay(LUOGHI, "foto", day);
  const r = await fetch(`https://it.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(place.wiki.replace(/ /g, "_"))}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error("Foto non disponibile oggi");
  const d = (await r.json()) as { thumbnail?: { source: string; width: number }; originalimage?: { source: string; width: number } };
  let src = d.thumbnail?.source ?? d.originalimage?.source;
  if (!src) throw new Error("Foto non disponibile oggi");
  if (/\/\d+px-/.test(src) && (d.originalimage?.width ?? 0) > 1200) src = src.replace(/\/\d+px-/, "/1200px-");
  else if (d.originalimage?.source) src = d.originalimage.source;
  const u = new URL(src);
  if (u.hostname !== "upload.wikimedia.org") throw new Error("Origine della foto non ammessa");
  return bytes(u.toString(), "image/*");
}

/** Anteprima audio (30 s) della canzone del giorno, dalla ricerca pubblica di iTunes. */
export async function songOfDay(day: string) {
  const song = pickOfDay(CANZONI, "canzone", day);
  const q = new URLSearchParams({ term: `${song.artist} ${song.title}`, entity: "song", limit: "10", country: "IT", media: "music" });
  const r = await fetch(`https://itunes.apple.com/search?${q}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("Canzone non disponibile oggi");
  const d = (await r.json()) as { results?: { artistName?: string; trackName?: string; previewUrl?: string }[] };
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  const artist = norm(song.artist.split(" e ")[0]);
  const title = norm(song.title).slice(0, 8);
  const hit =
    d.results?.find((x) => x.previewUrl && norm(x.artistName ?? "").includes(artist) && norm(x.trackName ?? "").includes(title)) ??
    d.results?.find((x) => x.previewUrl && norm(x.artistName ?? "").includes(artist));
  if (!hit?.previewUrl) throw new Error("Canzone non disponibile oggi");
  const u = new URL(hit.previewUrl);
  if (!/(^|\.)apple\.com$|(^|\.)mzstatic\.com$/.test(u.hostname)) throw new Error("Origine dell'audio non ammessa");
  return bytes(u.toString(), "audio/*");
}

export const MEDIA_CACHE = "public, max-age=86400, s-maxage=604800, immutable";
