"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mic, Music, Pause, Play } from "lucide-react";
import { useHub } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { apiFetch } from "@/lib/apiFetch";
import { countClick, playable } from "@/lib/radio";
import type { RadioStation } from "@/lib/types";

interface Now {
  title?: string; // brano o programma dichiarato dal flusso
  station?: string;
  show?: string; // descrizione del flusso
  program?: string; // dal palinsesto
  since?: string;
  host?: string;
  next?: string;
}

/** Radio preferite con ciò che stanno trasmettendo ora (titolo dal flusso, aggiornato ogni minuto). */
export default function LiveRadios({ max = 6 }: { max?: number }) {
  const { state, update } = useHub();
  const { item, play, close } = usePlayer();
  const favs = state.radio.favs.slice(0, max);
  // si chiede il titolo al flusso che si ascolta davvero (per Radio 24 quello ufficiale)
  const src = (s: RadioStation) => playable(s).url;
  const key = favs.map((f) => `${src(f)}\t${f.name}`).join("|");
  const [now, setNow] = useState<Record<string, Now>>({});

  useEffect(() => {
    if (!key) return;
    let dead = false;
    const run = () => {
      if (document.hidden) return;
      for (const [url, name] of key.split("|").map((k) => k.split("\t")))
        apiFetch(`/api/radio/now?url=${encodeURIComponent(url)}&name=${encodeURIComponent(name)}`)
          .then((r) => (r.ok ? (r.json() as Promise<Now>) : {}))
          .catch(() => ({}))
          .then((d) => !dead && setNow((s) => ({ ...s, [url]: s[url]?.title && !("title" in d) && !Object.keys(d).length ? s[url] : d })));
    };
    run();
    const t = setInterval(run, 60 * 1000);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [key]);

  if (!favs.length) return null;

  const listen = (s: RadioStation) => {
    const on = item?.kind === "audio" && item.live && item.title === s.name;
    if (on) return close();
    const { url, alts } = playable(s);
    const n = now[src(s)];
    play({ kind: "audio", url, alts, title: s.name, subtitle: n?.title ?? n?.program ?? [s.country, s.tags?.split(",").slice(0, 2).join(", ")].filter(Boolean).join(" · "), artwork: s.favicon ?? null, live: true });
    countClick(s.id);
    update((st) => ({ ...st, radio: { ...st.radio, recent: [s, ...st.radio.recent.filter((r) => r.id !== s.id)].slice(0, 12) } }));
  };

  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 font-semibold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[0.75em] font-bold text-white">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> IN DIRETTA
        </span>
        Le tue radio
      </h3>
      <ul className="grid grid-cols-1 gap-2 @xl:grid-cols-2 @4xl:grid-cols-3">
        {favs.map((s) => {
          const on = item?.kind === "audio" && item.live && item.title === s.name;
          const n = now[src(s)];
          const loaded = src(s) in now;
          const tags = s.tags?.split(",").filter(Boolean).slice(0, 2).join(", ");
          return (
            <li key={s.id}>
              <button onClick={() => listen(s)} className={`flex w-full items-center gap-3 rounded-lg border p-2 text-left ${on ? "border-primary bg-primary/10" : "border-line hover:bg-hover"}`}>
                <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-hover">
                  {s.favicon ? (
                    // eslint-disable-next-line @next/next/no-img-element -- logo della radio
                    <img src={s.favicon} alt="" className="h-full w-full object-contain" onError={(e) => (e.currentTarget.style.display = "none")} />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center font-bold text-muted">{s.name.slice(0, 2).toUpperCase()}</span>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 hover:opacity-100">{on ? <Pause size={18} /> : <Play size={18} />}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{s.name}</span>
                  <span className="line-clamp-2 text-[0.85em] text-muted">
                    {n?.title ? (
                      <><Music size={12} className="mr-1 inline align-[-1px]" />{n.title}</>
                    ) : n?.program ? (
                      <>
                        <Mic size={12} className="mr-1 inline align-[-1px]" /><span className="font-medium text-foreground">{n.program}</span>
                        {n.host ? ` con ${n.host}` : ""}
                      </>
                    ) : n?.show ? (
                      n.show
                    ) : loaded ? (
                      `In diretta${tags ? ` · ${tags}` : ""}`
                    ) : (
                      "…"
                    )}
                  </span>
                  {n?.program && (n.since || n.next || n.title) && (
                    <span className="block truncate text-[0.78em] text-muted">
                      {n.title ? `${n.program} · ` : ""}
                      {n.since ? `dalle ${n.since.replace(/^0/, "")}` : ""}
                      {n.next ? `${n.since ? " · " : ""}poi ${n.next.replace(/^0/, "")}` : ""}
                    </span>
                  )}
                </span>
                {on && <span className="shrink-0 text-[0.8em] font-semibold text-primary">In ascolto</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {state.radio.favs.length > max && <Link href="/radio" className="text-[0.9em] text-muted hover:underline">Tutte le radio preferite…</Link>}
    </div>
  );
}
