"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { finishSpotifyLogin } from "@/lib/spotify";

/** Pagina di ritorno da Spotify: completa l'accesso e torna dove si era. */
export default function SpotifyCallback() {
  const router = useRouter();
  const [err, setErr] = useState("");
  useEffect(() => {
    finishSpotifyLogin(new URLSearchParams(window.location.search)).then(
      (to) => router.replace(to),
      (e: Error) => setErr(e.message),
    );
  }, [router]);
  return (
    <div className="page">
      <div className="card max-w-lg">
        {err ? (
          <>
            <p className="font-semibold">Collegamento a Spotify non riuscito</p>
            <p className="mt-1 text-critical">{err}</p>
            <a className="btn mt-3" href="/impostazioni#spotify">Torna alle impostazioni</a>
          </>
        ) : (
          <p>Collego Spotify…</p>
        )}
      </div>
    </div>
  );
}
