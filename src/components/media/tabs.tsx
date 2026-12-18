"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson, timeAgo } from "@/lib/fetcher";
import { parseSpotifyUrl, usePlayer } from "@/lib/player";
import type { ChannelInfo, PodcastResult } from "@/lib/feed-types";
import { isNew, useMedia } from "./useMedia";
import YouTubeImport from "./YouTubeImport";
import YouTubeSearch, { searchUrl, type SearchKind, type SearchOrder, type SearchResult } from "./YouTubeSearch";
import { Search, TriangleAlert, X } from "lucide-react";

export function askNotifications() {
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
}

/** Segna la visita: le novità restano evidenziate per questa apertura. Restituisce la visita precedente. */
export function useMarkVisit() {
  const { state, update } = useHub();
  const [prevVisit] = useState(state.media.lastVisit);
  useEffect(() => {
    update((s) => ({ ...s, media: { ...s.media, lastVisit: Date.now() } }));
  }, [update]);
  return prevVisit;
}

export const PLAYER_HINT = "Quello che fai partire resta in riproduzione nel lettore in basso a destra, anche quando cambi pagina.";

/* ------------------------------ YouTube ------------------------------ */

export function YouTubeTab({ media, since }: { media: ReturnType<typeof useMedia>; since: number }) {
  const { state, update } = useHub();
  const { play } = usePlayer();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [filter, setFilter] = useState("tutti");

  // ricerca: parole → video e canali; link, @nome o id del canale → lo aggiunge direttamente
  const [sq, setSq] = useState(""); // ricerca mostrata
  const [kind, setKind] = useState<SearchKind>("tutto");
  const [order, setOrder] = useState<SearchOrder>("relevance");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [sErr, setSErr] = useState("");
  const [sBusy, setSBusy] = useState(false);
  const isChannelRef = (x: string) => /youtube\.com|youtu\.be/i.test(x) || /^@[\w.-]+$/.test(x) || /^UC[\w-]{22}$/.test(x);

  async function search(text: string, k: SearchKind, o: SearchOrder, page = "") {
    setSq(text);
    setSBusy(true);
    setSErr("");
    if (!page) setResult(null);
    try {
      const r = await getJson<SearchResult>(searchUrl(text, k, o, page));
      setResult((prev) => (page && prev ? { videos: [...prev.videos, ...r.videos.filter((v) => !prev.videos.some((x) => x.id === v.id))], channels: [...prev.channels, ...r.channels.filter((c) => !prev.channels.some((x) => x.channelId === c.channelId))], next: r.next } : r));
    } catch (err) {
      setSErr((err as Error).message);
    } finally {
      setSBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const text = q.trim();
    if (!text) return;
    if (!isChannelRef(text)) return void search(text, kind, order);
    setBusy(true);
    setMsg("");
    try {
      const c = await getJson<ChannelInfo>(`/api/youtube/resolve?q=${encodeURIComponent(text)}`);
      if (state.media.channels.some((x) => x.channelId === c.channelId)) setMsg("Questo canale c'è già.");
      else {
        update((s) => ({ ...s, media: { ...s.media, channels: [...s.media.channels, { id: newId(), ...c }] } }));
        setMsg(`Aggiunto: ${c.title}`);
        setQ("");
        askNotifications();
      }
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const [allChips, setAllChips] = useState(false);
  const remove = (id: string) =>
    update((s) => {
      const c = s.media.channels.find((x) => x.id === id);
      const ytHidden = c?.sub ? [...(s.media.ytHidden ?? []), c.channelId] : s.media.ytHidden;
      return { ...s, media: { ...s.media, ytHidden, channels: s.media.channels.filter((x) => x.id !== id) } };
    });
  const chips = allChips ? state.media.channels : state.media.channels.slice(0, 14);
  const videos = media.videos.filter((v) => filter === "tutti" || v.channel.id === filter).slice(0, 48);

  return (
    <>
      <section className="card flex flex-col gap-3">
        <form onSubmit={add} className="flex flex-wrap gap-2" role="search" data-tour="yt-cerca">
          <div className="relative min-w-0 flex-1 basis-64">
            <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input className="input w-full pl-9" type="search" enterKeyHint="search" placeholder="Cerca video o canali, oppure incolla il link di un canale" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca su YouTube" />
          </div>
          <button className="btn btn-primary" disabled={busy || sBusy}>{busy || sBusy ? "Cerco…" : "Cerca"}</button>
        </form>
        {msg && <p role="status">{msg}</p>}
        <YouTubeImport />
        {state.media.channels.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            <li><button className={`chip ${filter === "tutti" ? "chip-active" : ""}`} onClick={() => setFilter("tutti")}>Tutti</button></li>
            {chips.map((c) => (
              <li key={c.id} className="flex items-center gap-1">
                <button className={`chip flex items-center gap-2 ${filter === c.id ? "chip-active" : ""}`} onClick={() => setFilter(c.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.thumb && <img src={c.thumb} alt="" width={20} height={20} className="rounded-full" />}
                  {c.title}
                  {media.errors[c.id] && <TriangleAlert size={14} className="text-amber-500" aria-label={media.errors[c.id]} />}
                </button>
                <button className="btn-icon h-7 w-7" onClick={() => remove(c.id)} aria-label={`Togli ${c.title}`}><X size={14} aria-hidden /></button>
              </li>
            ))}
            {state.media.channels.length > 14 && (
              <li>
                <button className="chip" onClick={() => setAllChips((v) => !v)}>
                  {allChips ? "Mostra meno" : `Mostra tutti (${state.media.channels.length})`}
                </button>
              </li>
            )}
          </ul>
        )}
      </section>

      {sq && (
        <YouTubeSearch
          q={sq}
          kind={kind}
          order={order}
          result={result}
          busy={sBusy}
          error={sErr}
          onKind={(k) => (setKind(k), void search(sq, k, order))}
          onOrder={(o) => (setOrder(o), void search(sq, kind, o))}
          onMore={() => result?.next && void search(sq, kind, order, result.next)}
          onClose={() => (setSq(""), setResult(null), setSErr(""))}
        />
      )}

      {state.media.channels.length === 0 ? (
        <p className="text-muted">Cerca un canale qui sopra e premi «Segui»: qui vedrai i suoi ultimi video, con i nuovi evidenziati.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {videos.map((v) => (
            <li key={v.id} className="card p-0">
              <button
                className="group relative block w-full overflow-hidden rounded-t-xl text-left"
                onClick={() => play({ kind: "youtube", videoId: v.id, title: v.title, subtitle: v.channel.title })}
                aria-label={`Guarda: ${v.title}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.thumb} alt="" className="aspect-video w-full object-cover" loading="lazy" />
                <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-[2.5em] text-white opacity-0 transition group-hover:bg-black/30 group-hover:opacity-100">▶</span>
                {isNew(v.date, since) && <span className="absolute left-2 top-2 rounded-md bg-primary px-2 py-0.5 text-[0.8em] font-semibold text-primary-fg">NUOVO</span>}
              </button>
              <div className="p-3">
                <div className="line-clamp-2 font-medium">{v.title}</div>
                <div className="mt-1 text-[0.85em] text-muted">{v.channel.title} · {timeAgo(v.date)}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ------------------------------ Podcast ------------------------------ */

export function PodcastTab({ media, since }: { media: ReturnType<typeof useMedia>; since: number }) {
  const { state, update } = useHub();
  const { play } = usePlayer();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PodcastResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function search(e: FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      setResults(await getJson<PodcastResult[]>(`/api/podcasts/search?q=${encodeURIComponent(q.trim())}`));
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const subscribed = new Set(state.media.podcasts.map((p) => p.feedUrl));
  const subscribe = (r: PodcastResult) => {
    update((s) => ({ ...s, media: { ...s.media, podcasts: [...s.media.podcasts, { id: newId(), ...r }] } }));
    askNotifications();
  };
  const remove = (id: string) => update((s) => ({ ...s, media: { ...s.media, podcasts: s.media.podcasts.filter((p) => p.id !== id) } }));

  return (
    <>
      <section className="card flex flex-col gap-3">
        <form onSubmit={search} className="flex flex-wrap gap-2">
          <input className="input min-w-64 flex-1" placeholder="Cerca un podcast per nome, es. Il Mondo, Market Talk…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca podcast" />
          <button className="btn btn-primary" disabled={busy}>{busy ? "Cerco…" : "Cerca"}</button>
        </form>
        {msg && <p role="status">{msg}</p>}
        {results && (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {results.length === 0 && <li className="text-muted">Nessun risultato.</li>}
            {results.map((r) => (
              <li key={r.feedUrl} className="flex items-center gap-3 rounded-lg border border-line p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.artwork && <img src={r.artwork} alt="" width={48} height={48} className="rounded-md" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{r.title}</div>
                  <div className="truncate text-[0.85em] text-muted">{r.author}</div>
                </div>
                <button className="btn py-1" disabled={subscribed.has(r.feedUrl)} onClick={() => subscribe(r)}>
                  {subscribed.has(r.feedUrl) ? "Seguito" : "Segui"}
                </button>
              </li>
            ))}
          </ul>
        )}
        {state.media.podcasts.length > 0 && (
          <div>
            <h2 className="mb-2 font-semibold">Podcast che segui</h2>
            <ul className="flex flex-wrap gap-2">
              {state.media.podcasts.map((p) => (
                <li key={p.id} className="flex items-center gap-1 rounded-full border border-line py-1 pl-3 pr-1">
                  {p.title}
                  {media.errors[p.id] && <span title={media.errors[p.id]}>⚠</span>}
                  <button className="btn-icon h-7 w-7" onClick={() => remove(p.id)} aria-label={`Smetti di seguire ${p.title}`}>✕</button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {state.media.podcasts.length === 0 ? (
        <p className="text-muted">Cerca e segui i tuoi podcast: qui troverai le ultime puntate da ascoltare senza uscire dall&apos;hub.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {media.episodes.slice(0, 40).map((ep) => (
            <li key={ep.podcast.id + ep.id} className="card flex items-center gap-4 py-3">
              <button
                className="btn btn-primary h-12 w-12 shrink-0 rounded-full p-0 text-[1.2em]"
                onClick={() => play({ kind: "audio", url: ep.audio!.url, title: ep.title, subtitle: ep.podcast.title, artwork: ep.image ?? ep.podcast.artwork })}
                aria-label={`Ascolta: ${ep.title}`}
              >▶</button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {isNew(ep.date, since) && <span className="rounded-md bg-primary px-2 py-0.5 text-[0.75em] font-semibold text-primary-fg">NUOVO</span>}
                  <span className="truncate font-medium">{ep.title}</span>
                </div>
                <div className="text-[0.85em] text-muted">
                  {ep.podcast.title} · {timeAgo(ep.date)}{ep.audio?.duration ? ` · ${ep.audio.duration}` : ""}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ------------------------------ Spotify ------------------------------ */

const TYPE_LABEL: Record<string, string> = {
  show: "Podcast", episode: "Puntata", playlist: "Playlist", album: "Album", track: "Brano", artist: "Artista",
};

export function SpotifyTab() {
  const { state, update } = useHub();
  const { play } = usePlayer();
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    const parsed = parseSpotifyUrl(url);
    if (!parsed) {
      setMsg("Incolla un link di Spotify: in Spotify premi ⋯ › Condividi › Copia link.");
      return;
    }
    if (state.media.spotify.some((s) => s.spotifyId === parsed.id)) {
      setMsg("C'è già.");
      return;
    }
    setBusy(true);
    let title = TYPE_LABEL[parsed.type] ?? "Spotify";
    let thumb: string | null = null;
    try {
      const d = await getJson<{ title: string; thumb: string | null }>(`/api/spotify/oembed?url=${encodeURIComponent(parsed.url)}`);
      title = d.title;
      thumb = d.thumb;
    } catch {
      /* titolo generico */
    }
    update((s) => ({
      ...s,
      media: { ...s.media, spotify: [...s.media.spotify, { id: newId(), url: parsed.url, type: parsed.type, spotifyId: parsed.id, title, thumb }] },
    }));
    setBusy(false);
    setUrl("");
    setMsg(`Aggiunto: ${title}`);
  }

  const remove = (id: string) => update((s) => ({ ...s, media: { ...s.media, spotify: s.media.spotify.filter((x) => x.id !== id) } }));

  return (
    <>
      <section className="card flex flex-col gap-3">
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <input className="input min-w-64 flex-1" placeholder="Incolla il link di un podcast, playlist, album o brano Spotify" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Link Spotify" />
          <button className="btn btn-primary" disabled={busy}>Aggiungi</button>
        </form>
        <p className="text-[0.9em] text-muted">
          Per avere il link: in Spotify premi ⋯ › Condividi › Copia link. Con un account Spotify collegato nel browser si ascolta per intero, altrimenti solo un&apos;anteprima.
        </p>
        {msg && <p role="status">{msg}</p>}
      </section>

      {state.media.spotify.length === 0 ? (
        <p className="text-muted">Nessun contenuto Spotify aggiunto.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7">
          {state.media.spotify.map((s) => (
            <li key={s.id} className="card relative p-0">
              <button className="block w-full text-left" onClick={() => play({ kind: "spotify", type: s.type, spotifyId: s.spotifyId, title: s.title })} aria-label={`Ascolta: ${s.title}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.thumb ? <img src={s.thumb} alt="" className="aspect-square w-full rounded-t-xl object-cover" /> : <div className="aspect-square w-full rounded-t-xl bg-hover" />}
                <div className="p-3">
                  <div className="line-clamp-2 font-medium">{s.title}</div>
                  <div className="text-[0.85em] text-muted">{TYPE_LABEL[s.type] ?? s.type}</div>
                </div>
              </button>
              <button className="btn-icon absolute right-2 top-2" onClick={() => remove(s.id)} aria-label={`Togli ${s.title}`}>✕</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
