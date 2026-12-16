"use client";

import { useEffect, useState } from "react";
import { AudioLines, Play, Radio as RadioIcon, Star, StarOff } from "lucide-react";
import { useHub } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { countClick, playable, searchStations } from "@/lib/radio";
import type { RadioStation } from "@/lib/types";
import Screen from "@m/ui/Screen";
import { Empty, Loading, SearchField, Section, SelectRow } from "@m/ui/kit";
import { SwipeRow, toast } from "@m/ui/overlays";

const GENRES: [string, string][] = [["", "Più ascoltate"], ["news", "Notizie"], ["talk", "Parlato"], ["pop", "Pop"], ["rock", "Rock"], ["jazz", "Jazz"], ["classical", "Classica"], ["80s", "Anni '80"], ["oldies", "Successi di ieri"], ["dance", "Dance"]];
const AREAS: [string, string][] = [["IT", "Italia"], ["", "Tutto il mondo"], ["US", "Stati Uniti"], ["GB", "Regno Unito"], ["FR", "Francia"], ["DE", "Germania"], ["ES", "Spagna"], ["CH", "Svizzera"]];

function Logo({ s, size = 48 }: { s: RadioStation; size?: number }) {
  const [bad, setBad] = useState(false);
  if (s.favicon && !bad)
    // eslint-disable-next-line @next/next/no-img-element -- logo della radio da un sito esterno
    return <img src={s.favicon} alt="" width={size} height={size} className="shrink-0 rounded-lg bg-white object-contain p-0.5 shadow-sm" referrerPolicy="no-referrer" loading="lazy" onError={() => setBad(true)} />;
  return <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-tint/15 font-bold text-tint" style={{ width: size, height: size }}>{s.name.slice(0, 2).toUpperCase()}</span>;
}

function useStation(s: RadioStation) {
  const { state, update } = useHub();
  const { item, play, close } = usePlayer();
  const fav = state.radio.favs.some((f) => f.id === s.id);
  const playing = item?.kind === "audio" && item.live && item.title === s.name;
  const listen = () => {
    if (playing) return close();
    const { url, alts } = playable(s);
    play({ kind: "audio", url, alts, title: s.name, subtitle: [s.country, s.tags?.split(",").slice(0, 3).join(", ")].filter(Boolean).join(" · "), artwork: s.favicon ?? null, live: true });
    countClick(s.id);
    update((st) => ({ ...st, radio: { ...st.radio, recent: [s, ...st.radio.recent.filter((r) => r.id !== s.id)].slice(0, 12) } }));
  };
  const toggleFav = () => {
    update((st) => ({ ...st, radio: { ...st.radio, favs: fav ? st.radio.favs.filter((f) => f.id !== s.id) : [...st.radio.favs, s] } }));
    toast(fav ? "Tolta dalle preferite" : "Aggiunta alle preferite", fav ? StarOff : Star);
  };
  return { fav, playing, listen, toggleFav };
}

function StationCell({ s }: { s: RadioStation }) {
  const { fav, playing, listen, toggleFav } = useStation(s);
  return (
    <SwipeRow left={[{ label: fav ? "Togli" : "Preferita", color: "#ffcc00", icon: fav ? StarOff : Star, onPress: toggleFav }]}>
      <button className="row row-tap gap-3 text-left" onClick={listen} aria-label={playing ? `Ferma ${s.name}` : `Ascolta ${s.name}`}>
        <Logo s={s} size={44} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate ${playing ? "font-semibold text-tint" : ""}`}>{s.name}</span>
          <span className="block truncate t-sub text-ios-label2">{[s.country, s.tags?.split(",").slice(0, 3).join(", "), s.bitrate ? `${s.bitrate} kbps` : ""].filter(Boolean).join(" · ")}</span>
        </span>
        {playing ? <AudioLines size={20} className="text-tint" /> : fav ? <Star size={16} className="text-[#ffcc00]" fill="currentColor" /> : null}
      </button>
    </SwipeRow>
  );
}

function FavTile({ s }: { s: RadioStation }) {
  const { playing, listen } = useStation(s);
  return (
    <button onClick={listen} className="press flex w-[5.5rem] shrink-0 flex-col items-center gap-1.5 text-center" aria-label={playing ? `Ferma ${s.name}` : `Ascolta ${s.name}`}>
      <span className={`relative rounded-xl ${playing ? "ring-2 ring-tint ring-offset-2 ring-offset-ios-bg" : ""}`}>
        <Logo s={s} size={76} />
        <span className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white">{playing ? <AudioLines size={13} /> : <Play size={12} fill="currentColor" />}</span>
      </span>
      <span className="line-clamp-2 t-cap leading-tight">{s.name}</span>
    </button>
  );
}

/** Radio come l'app Musica: preferite in alto da toccare, poi ricerca per nome, paese e genere. */
export default function Radio() {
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
    searchStations({ name: query || undefined, tag: genre || undefined, country: area || undefined }).then((l) => !dead && setList(l)).catch((e: Error) => !dead && setErr(e.message));
    return () => { dead = true; };
  }, [area, genre, query]);
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 500);
    return () => clearTimeout(t);
  }, [q]);
  const { favs, recent } = state.radio;
  const rec = recent.filter((r) => !favs.some((f) => f.id === r.id)).slice(0, 6);
  return (
    <Screen title="Radio" large header={<SearchField value={q} onChange={setQ} placeholder="Cerca una radio (Radio 24, RTL…)" onSubmit={() => setQuery(q.trim())} />}>
      {!query && (
        <>
          <p className="px-4 pb-2 t-title3">Preferite</p>
          {favs.length ? (
            <div className="snap-x mb-6 gap-3 px-4">{favs.map((s) => <FavTile key={s.id} s={s} />)}</div>
          ) : <p className="px-4 pb-6 t-sub text-ios-label2">Scorri una radio verso destra per averla sempre qui.</p>}
          {rec.length > 0 && <Section header="Ascoltate di recente">{rec.map((s) => <StationCell key={s.id} s={s} />)}</Section>}
        </>
      )}
      <div className="snap-x mb-3 gap-2 px-4">
        {GENRES.map(([k, l]) => (
          <button key={k} onClick={() => setGenre(k)} className={`press whitespace-nowrap rounded-full px-3.5 py-1.5 t-sub font-medium ${genre === k ? "bg-tint text-white" : "bg-ios-cell"}`}>{l}</button>
        ))}
      </div>
      <Section><SelectRow label="Paese" icon={RadioIcon} iconBg="#ff2d55" value={area} options={AREAS.map(([k, l]) => ({ value: k, label: l }))} onChange={setArea} /></Section>
      {err && <Section><div className="row-wrap"><Empty title="Radio non disponibili" text={err} /></div></Section>}
      {!err && !list && <Loading text="Cerco le radio…" />}
      {list && (
        <Section header={query ? `Risultati per «${query}»` : GENRES.find(([k]) => k === genre)?.[1]} footer="Elenco da Radio Browser, archivio libero e gratuito. La radio continua mentre usi le altre sezioni e dallo schermo bloccato.">
          {list.map((s) => <StationCell key={s.id} s={s} />)}
          {!list.length && <div className="row-wrap"><Empty title="Nessuna radio trovata" /></div>}
        </Section>
      )}
    </Screen>
  );
}
