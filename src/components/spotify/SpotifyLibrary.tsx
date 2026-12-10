"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { usePlayer } from "@/lib/player";
import { connectSpotify, liked, sp, useSpotify } from "@/lib/spotify";
import SpotifyAccount from "./SpotifyAccount";

interface Img {
  url: string;
}
interface Thing {
  id: string;
  type: string;
  name: string;
  sub: string;
  image: string | null;
}
type Raw = { id: string; type: string; name: string; images?: Img[]; album?: { images?: Img[] }; artists?: { name: string }[]; owner?: { display_name?: string }; publisher?: string };

const pic = (r: Raw) => {
  const imgs = r.images ?? r.album?.images ?? [];
  return imgs.at(-2)?.url ?? imgs[0]?.url ?? null;
};
const toThing = (r: Raw): Thing => ({
  id: r.id,
  type: r.type,
  name: r.name,
  sub: r.artists?.map((a) => a.name).join(", ") || r.owner?.display_name || r.publisher || "",
  image: pic(r),
});
const LABEL: Record<string, string> = { liked: "Preferito", track: "Brano", album: "Album", playlist: "Playlist", show: "Podcast", episode: "Puntata", artist: "Artista" };

/** Con Spotify Premium collegato: ricerca, playlist, podcast seguiti e ascolti recenti, da sentire per intero nell'hub. */
export default function SpotifyLibrary() {
  const s = useSpotify();
  const { play } = usePlayer();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Thing[] | null>(null);
  const [lib, setLib] = useState<{ title: string; items: Thing[] }[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!s.connected) return;
    const get = <T,>(p: string) => sp<T>(p).catch(() => null);
    void Promise.all([
      get<{ items: Raw[] }>("/me/playlists?limit=30"),
      get<{ items: { show: Raw }[] }>("/me/shows?limit=30"),
      get<{ items: { album: Raw }[] }>("/me/albums?limit=30"),
      get<{ items: { track: Raw }[] }>("/me/player/recently-played?limit=30"),
      get<{ items: { track: Raw }[] }>("/me/tracks?limit=50"),
      get<{ artists: { items: Raw[] } }>("/me/following?type=artist&limit=30"),
    ]).then(([pl, shows, albums, recent, fav, artists]) => {
      const favs = (fav?.items ?? []).map((x) => x.track).filter(Boolean);
      liked.uris = favs.map((t) => `spotify:track:${t.id}`);
      const seen = new Set<string>();
      const uniq = (xs: Thing[]) => xs.filter((x) => x && !seen.has(x.type + x.id) && seen.add(x.type + x.id));
      setLib(
        [
          { title: "Brani che ti piacciono", items: favs.map((t) => ({ ...toThing(t), type: "liked" })) },
          { title: "Ascoltati di recente", items: uniq((recent?.items ?? []).map((x) => toThing(x.track))) },
          { title: "Le tue playlist", items: uniq((pl?.items ?? []).filter(Boolean).map(toThing)) },
          { title: "I tuoi podcast", items: uniq((shows?.items ?? []).map((x) => toThing(x.show))) },
          { title: "Artisti che segui", items: uniq((artists?.artists.items ?? []).map(toThing)) },
          { title: "I tuoi album", items: uniq((albums?.items ?? []).map((x) => toThing(x.album))) },
        ].filter((g) => g.items.length),
      );
    });
  }, [s.connected]);

  async function search(e: FormEvent) {
    e.preventDefault();
    if (!q.trim()) return setResults(null);
    try {
      const d = await sp<Record<string, { items: (Raw | null)[] }>>(`/search?${new URLSearchParams({ q, type: "track,album,playlist,show,artist", limit: "8", market: "IT" })}`);
      const order = ["tracks", "artists", "albums", "playlists", "shows"];
      setResults(order.flatMap((k) => (d[k]?.items ?? []).filter((x): x is Raw => !!x).map(toThing)));
      setErr("");
    } catch (x) {
      setErr((x as Error).message);
    }
  }

  const listen = (t: Thing) => play({ kind: "spotify", type: t.type, spotifyId: t.id, title: t.name, subtitle: t.sub });

  if (!s.configured || !s.connected)
    return (
      <section className="card flex flex-col items-start gap-2">
        <h2 className="font-semibold">Spotify per intero, dentro l&apos;hub</h2>
        <p className="text-[0.92em] text-muted">Con un account Spotify Premium collegato ascolti brani, playlist e podcast completi, con i comandi nel lettore dell&apos;hub, e cerchi direttamente qui.</p>
        {s.configured ? (
          <button className="btn btn-primary" onClick={() => connectSpotify("/ascolta?tab=spotify").catch((x: Error) => setErr(x.message))}>Collega Spotify</button>
        ) : (
          <a className="btn" href="/impostazioni#spotify">Configura Spotify (una volta)</a>
        )}
        {err && <p className="text-critical">{err}</p>}
      </section>
    );

  return (
    <section className="flex flex-col gap-4">
      <SpotifyAccount />
      <form onSubmit={search} className="card flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input w-full pl-9" placeholder="Cerca su Spotify: brani, artisti, album, podcast…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca su Spotify" />
        </div>
        <button className="btn btn-primary">Cerca</button>
      </form>
      {err && <p className="text-critical">{err}</p>}
      {results && <Row title="Risultati" items={results} onPick={listen} />}
      {lib.map((g) => (
        <Row key={g.title} title={g.title} items={g.items} onPick={listen} action={g.items[0]?.type === "liked" ? { label: "▶ Riproduci tutti", run: () => listen(g.items[0]) } : undefined} />
      ))}
    </section>
  );
}

function Row({ title, items, onPick, action }: { title: string; items: Thing[]; onPick: (t: Thing) => void; action?: { label: string; run: () => void } }) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <h2 className="font-semibold">{title}</h2>
        {action && <button className="btn py-1 text-[0.88em]" onClick={action.run}>{action.label}</button>}
      </div>
      {items.length === 0 ? (
        <p className="text-muted">Niente.</p>
      ) : (
        <ul className="flex gap-3 overflow-x-auto pb-2">
          {items.map((t) => (
            <li key={`${t.type}${t.id}`} className="w-36 shrink-0">
              <button className="block w-full text-left" onClick={() => onPick(t)} title={`Ascolta: ${t.name}`}>
                {t.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.image} alt="" className={`aspect-square w-full object-cover ${t.type === "artist" ? "rounded-full" : "rounded-xl"}`} />
                ) : (
                  <div className="aspect-square w-full rounded-xl bg-hover" />
                )}
                <div className="mt-1 line-clamp-2 text-[0.9em] font-medium">{t.name}</div>
                <div className="truncate text-[0.8em] text-muted">{LABEL[t.type] ?? t.type}{t.sub ? ` · ${t.sub}` : ""}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
