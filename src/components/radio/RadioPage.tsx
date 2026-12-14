"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Pause, Play, Radio, Search, Star } from "lucide-react";
import { useHub } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { countClick, searchStations } from "@/lib/radio";
import type { RadioStation } from "@/lib/types";

const GENRES: [string, string][] = [
  ["", "Le più ascoltate"],
  ["news", "Notizie"],
  ["talk", "Parlato"],
  ["pop", "Pop"],
  ["rock", "Rock"],
  ["jazz", "Jazz"],
  ["classical", "Classica"],
  ["80s", "Anni '80"],
  ["oldies", "Successi di ieri"],
  ["dance", "Dance"],
];
const AREAS: [string, string][] = [
  ["IT", "Italia"],
  ["", "Tutto il mondo"],
  ["US", "Stati Uniti"],
  ["GB", "Regno Unito"],
  ["FR", "Francia"],
  ["DE", "Germania"],
  ["ES", "Spagna"],
  ["CH", "Svizzera"],
];

function Logo({ s, size = 44 }: { s: RadioStation; size?: number }) {
  const [bad, setBad] = useState(false);
  if (s.favicon && !bad)
    // eslint-disable-next-line @next/next/no-img-element -- logo della radio da un sito esterno
    return <img src={s.favicon} alt="" width={size} height={size} className="shrink-0 rounded-lg bg-white object-contain p-0.5" referrerPolicy="no-referrer" loading="lazy" onError={() => setBad(true)} />;
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary/15 font-bold text-primary" style={{ width: size, height: size }}>
      {s.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

function StationRow({ s }: { s: RadioStation }) {
  const { state, update } = useHub();
  const { item, play, close } = usePlayer();
  const fav = state.radio.favs.some((f) => f.id === s.id);
  const playing = item?.kind === "audio" && item.live && item.url === s.url;
  const listen = () => {
    if (playing) return close();
    play({ kind: "audio", url: s.url, title: s.name, subtitle: [s.country, s.tags?.split(",").slice(0, 3).join(", ")].filter(Boolean).join(" · "), artwork: s.favicon ?? null, live: true });
    countClick(s.id);
    update((st) => ({ ...st, radio: { ...st.radio, recent: [s, ...st.radio.recent.filter((r) => r.id !== s.id)].slice(0, 12) } }));
  };
  const toggleFav = () =>
    update((st) => ({ ...st, radio: { ...st.radio, favs: fav ? st.radio.favs.filter((f) => f.id !== s.id) : [...st.radio.favs, s] } }));
  return (
    <li className={`flex items-center gap-3 rounded-xl px-2 py-2 ${playing ? "bg-primary/10" : "hover:bg-hover"}`}>
      <button onClick={listen} className="relative shrink-0" aria-label={playing ? `Ferma ${s.name}` : `Ascolta ${s.name}`}>
        <Logo s={s} />
        <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/45 text-white opacity-0 transition-opacity hover:opacity-100">
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </span>
      </button>
      <button onClick={listen} className="min-w-0 flex-1 text-left">
        <span className="block truncate font-medium">{s.name}</span>
        <span className="block truncate text-[0.82em] text-muted">
          {playing ? "In ascolto · " : ""}
          {[s.country, s.tags?.split(",").slice(0, 3).join(", "), s.bitrate ? `${s.bitrate} kbps` : ""].filter(Boolean).join(" · ")}
        </span>
      </button>
      <button className="btn-icon h-9 w-9" onClick={toggleFav} aria-label={fav ? "Togli dalle preferite" : "Aggiungi alle preferite"} title={fav ? "Togli dalle preferite" : "Aggiungi alle preferite"} aria-pressed={fav}>
        <Star size={18} className={fav ? "fill-amber-400 text-amber-500" : ""} />
      </button>
    </li>
  );
}

export default function RadioPage() {
  const { state } = useHub();
  const [area, setArea] = useState("IT");
  const [genre, setGenre] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [list, setList] = useState<RadioStation[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let dead = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nuova ricerca
    setList(null);
    setErr("");
    searchStations({ name: query || undefined, tag: genre || undefined, country: area || undefined })
      .then((l) => !dead && setList(l))
      .catch((e: Error) => !dead && setErr(e.message));
    return () => {
      dead = true;
    };
  }, [area, genre, query]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setQuery(q.trim());
  };
  const { favs, recent } = state.radio;

  return (
    <div className="page flex flex-col gap-4">
      <header className="flex items-center gap-3">
        <Radio size={26} className="text-primary" />
        <h1 className="page-title">Radio</h1>
      </header>
      <p className="-mt-2 text-muted">Radio in diretta da tutto il mondo, gratis. Si ascoltano nel lettore dell&apos;hub e continuano mentre passi da una sezione all&apos;altra.</p>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-4">
          <section className="card">
            <h2 className="mb-2 flex items-center gap-2 font-semibold"><Star size={17} className="fill-amber-400 text-amber-500" /> Preferite</h2>
            {!favs.length ? <p className="text-muted">Tocca la stella accanto a una radio per averla sempre qui.</p> : <ul className="flex flex-col">{favs.map((s) => <StationRow key={s.id} s={s} />)}</ul>}
          </section>
          {recent.length > 0 && (
            <section className="card">
              <h2 className="mb-2 font-semibold">Ascoltate di recente</h2>
              <ul className="flex flex-col">{recent.filter((r) => !favs.some((f) => f.id === r.id)).slice(0, 6).map((s) => <StationRow key={s.id} s={s} />)}</ul>
            </section>
          )}
        </div>

        <section className="card flex flex-col gap-3">
          <form onSubmit={submit} className="flex gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line px-3">
              <Search size={16} className="text-muted" />
              <input className="min-w-0 flex-1 bg-transparent py-2 outline-none" placeholder="Cerca una radio (es. Radio 24, RTL, Deejay…)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca una radio" />
            </label>
            <select className="input" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Paese">
              {AREAS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <button className="btn btn-primary" type="submit">Cerca</button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {GENRES.map(([k, l]) => (
              <button key={k} className={`chip ${genre === k ? "chip-active" : ""}`} onClick={() => setGenre(k)}>{l}</button>
            ))}
            {query && <button className="chip" onClick={() => (setQuery(""), setQ(""))}>✕ «{query}»</button>}
          </div>
          {err && <p className="text-muted">{err}</p>}
          {!err && !list && <p className="text-muted">Cerco le radio…</p>}
          {list && !list.length && <p className="text-muted">Nessuna radio trovata.</p>}
          {list && list.length > 0 && <ul className="grid gap-x-4 md:grid-cols-2">{list.map((s) => <StationRow key={s.id} s={s} />)}</ul>}
          <p className="text-[0.8em] text-muted">Elenco da Radio Browser, archivio libero e gratuito. Se una radio non parte, probabilmente trasmette solo in modo non sicuro (http), che il browser non lascia ascoltare dentro l'hub.</p>
        </section>
      </div>
    </div>
  );
}
