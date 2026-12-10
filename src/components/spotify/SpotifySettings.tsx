"use client";

import { useState } from "react";
import { clientId, connectSpotify, disconnectSpotify, redirectUri, setClientId, useSpotify } from "@/lib/spotify";

/** Impostazioni › Spotify: configurazione dell'app (una volta) e collegamento dell'account Premium. */
export default function SpotifySettings() {
  const s = useSpotify();
  const fromEnv = !!process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID;
  const [id, setId] = useState(() => (typeof window !== "undefined" && !fromEnv ? clientId() : ""));
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const uri = typeof window !== "undefined" ? redirectUri() : "";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[0.92em] text-muted">
        Con Spotify <b>Premium</b> l&apos;hub diventa un dispositivo Spotify («Hub personale»): brani, playlist e podcast si ascoltano per intero nel lettore dell&apos;hub, con ricerca e libreria nella pagina «Podcast e audiolibri › Spotify». Senza collegamento resta il lettore incorporato.
      </p>
      {!fromEnv && (
        <div className="flex flex-col gap-1">
          <label className="text-[0.9em] font-medium" htmlFor="sp-client">Client ID dell&apos;app Spotify</label>
          <div className="flex flex-wrap gap-2">
            <input id="sp-client" className="input min-w-64 flex-1 font-mono" value={id} onChange={(e) => setId(e.target.value)} placeholder="32 caratteri, da developer.spotify.com" />
            <button className="btn" onClick={() => setClientId(id)}>Salva</button>
          </div>
          <span className="text-[0.85em] text-muted">Si crea una volta sola (gratis): passi nella guida docs/spotify.md. Così vale solo su questo browser; per tutti, mettilo su Vercel come NEXT_PUBLIC_SPOTIFY_CLIENT_ID.</span>
        </div>
      )}
      <div className="flex flex-col gap-1 text-[0.9em]">
        <span className="font-medium">Indirizzo di ritorno da inserire nell&apos;app Spotify (Redirect URI)</span>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded bg-hover px-2 py-1">{uri}</code>
          <button className="btn py-1" onClick={() => { void navigator.clipboard.writeText(uri); setCopied(true); }}>{copied ? "Copiato ✓" : "Copia"}</button>
        </div>
      </div>
      {s.connected ? (
        <div className="flex flex-wrap items-center gap-3">
          <span>✅ Spotify collegato{s.ready ? " · lettore pronto" : ""}</span>
          <button className="btn py-1" onClick={disconnectSpotify}>Scollega</button>
        </div>
      ) : (
        <button className="btn btn-primary self-start" disabled={!s.configured} onClick={() => connectSpotify("/impostazioni#spotify").catch((e: Error) => setErr(e.message))}>
          Collega Spotify
        </button>
      )}
      {s.error && <p className="text-critical">{s.error}</p>}
      {err && <p className="text-critical">{err}</p>}
    </div>
  );
}
