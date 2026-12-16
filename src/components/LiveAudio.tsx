"use client";

import { bindMedia } from "@/lib/player";

import { useEffect, useRef, useState } from "react";
import { bindVolume } from "@/lib/volume";

/**
 * Audio in diretta (radio): flussi normali e HLS (.m3u8, con hls.js dove il browser non li legge da solo).
 * Se un flusso non va si passa da solo al successivo (alts); l'errore appare solo quando non ne resta nessuno.
 */
export default function LiveAudio({ url, alts }: { url: string; alts?: string[] }) {
  const ref = useRef<HTMLAudioElement>(null);
  // pausa/play anche dalla barra in alto
  useEffect(() => {
    bindMedia(ref.current);
    return () => bindMedia(null);
  }, []);
  const viaHlsJs = useRef(false);
  const list = [url, ...(alts ?? [])];
  const key = list.join("|");
  const [state, setState] = useState({ key, i: 0 });
  const [blocked, setBlocked] = useState(false); // il browser non lascia partire l'audio da solo (dopo un ricaricamento)
  const i = state.key === key ? state.i : 0;
  const current = list[i];
  const failed = i >= list.length;
  const next = () => setState((s) => ({ key, i: (s.key === key ? s.i : 0) + 1 }));

  useEffect(() => {
    const el = ref.current;
    if (!el || !current) return;
    bindVolume(el);
    let destroy = () => {};
    let gone = false;
    viaHlsJs.current = false;
    const isHls = /\.m3u8(\?|$)/i.test(current);
    if (isHls && !el.canPlayType("application/vnd.apple.mpegurl")) {
      viaHlsJs.current = true;
      void import("hls.js").then(({ default: Hls }) => {
        if (gone) return;
        if (!Hls.isSupported()) return next();
        const h = new Hls();
        h.loadSource(current);
        h.attachMedia(el);
        h.on(Hls.Events.MANIFEST_PARSED, () => void el.play().then(() => setBlocked(false)).catch((e: Error) => e.name === "NotAllowedError" && setBlocked(true)));
        h.on(Hls.Events.ERROR, (_e, d) => {
          if (d.fatal) next();
        });
        destroy = () => h.destroy();
      });
    } else {
      el.src = current;
      void el.play().then(() => setBlocked(false)).catch((e: Error) => e.name === "NotAllowedError" && setBlocked(true));
    }
    return () => {
      gone = true;
      destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- next dipende solo da key
  }, [current, key]);

  return (
    <>
      <audio
        ref={ref}
        controls
        className="w-full"
        onPlay={() => setBlocked(false)}
        onError={() => {
          // con hls.js gli errori arrivano già da Hls.Events.ERROR
          if (!viaHlsJs.current) next();
        }}
      />
      {blocked && !failed && (
        <button className="btn btn-primary self-start py-1" onClick={() => void ref.current?.play().then(() => setBlocked(false)).catch(() => {})}>
          ▶ Riprendi l&apos;ascolto
        </button>
      )}
      {failed && <p className="text-[0.85em] text-critical">Questa radio non si può ascoltare qui: nessuno dei suoi flussi risponde in modo sicuro (https), oppure è spenta.</p>}
    </>
  );
}
