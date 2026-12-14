"use client";

import { useEffect, useRef, useState } from "react";
import { Headphones, Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { controls, playOnHub, useSpotify } from "@/lib/spotify";

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Lettore Spotify completo dentro il riquadro del lettore dell'hub. */
export default function SpotifyPlayer({ type, id }: { type: string; id: string }) {
  const sp = useSpotify();
  const [err, setErr] = useState("");
  const started = useRef("");
  const [now, setNow] = useState(0);

  // appena il lettore è pronto fa partire il contenuto scelto (una volta per contenuto)
  useEffect(() => {
    const key = `${type}:${id}`;
    if (!sp.ready || started.current === key) return;
    started.current = key;
    playOnHub(type, id).then(
      () => setErr(""),
      (e: Error) => setErr(e.message),
    );
  }, [sp.ready, type, id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- orologio per la barra di avanzamento
    setNow(Date.now());
    if (sp.paused) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [sp.paused, sp.at]);

  const pos = sp.paused || !sp.at ? sp.position : Math.min(sp.duration, sp.position + (now - sp.at));
  const t = sp.track;
  const message = err || sp.error;

  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="flex items-center gap-3">
        {t?.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.image} alt="" width={64} height={64} className="h-16 w-16 rounded-lg object-cover" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-[#1DB954]/15 text-[#1DB954]"><Headphones size={26} /></div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{t?.name ?? (sp.ready ? "Avvio…" : "Collego il lettore Spotify…")}</div>
          <div className="truncate text-[0.88em] text-muted">{t ? `${t.artists}${t.album ? ` · ${t.album}` : ""}` : "Spotify Premium, dentro l'hub"}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 text-[0.78em] tabular-nums text-muted">
        <span className="w-9 text-right">{fmt(pos)}</span>
        <input
          type="range"
          min={0}
          max={Math.max(sp.duration, 1)}
          value={pos}
          onChange={(e) => void controls.current?.seek(Number(e.target.value))}
          className="flex-1 accent-[#1DB954]"
          aria-label="Posizione"
          disabled={!t}
        />
        <span className="w-9">{fmt(sp.duration)}</span>
      </div>

      <div className="flex items-center justify-center gap-2">
        <button className="btn-icon h-10 w-10" onClick={() => void controls.current?.prev()} aria-label="Precedente" disabled={!sp.ready}><SkipBack size={18} /></button>
        <button className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1DB954] text-black hover:brightness-110 disabled:opacity-50" onClick={() => void controls.current?.toggle()} aria-label={sp.paused ? "Riproduci" : "Pausa"} disabled={!sp.ready}>
          {sp.paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}
        </button>
        <button className="btn-icon h-10 w-10" onClick={() => void controls.current?.next()} aria-label="Successivo" disabled={!sp.ready}><SkipForward size={18} /></button>
        <label className="ml-3 flex items-center gap-1 text-muted">
          <Volume2 size={16} />
          <input type="range" min={0} max={1} step={0.05} value={sp.volume} onChange={(e) => void controls.current?.volume(Number(e.target.value))} className="w-20 accent-[#1DB954]" aria-label="Volume" />
        </label>
      </div>
      {message && <p className="text-[0.85em] text-critical" role="status">{message}</p>}
    </div>
  );
}
