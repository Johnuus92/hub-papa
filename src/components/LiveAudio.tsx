"use client";

import { useEffect, useRef, useState } from "react";

/** Audio in diretta (radio): flussi normali e HLS (.m3u8, con hls.js dove il browser non li legge da solo). */
export default function LiveAudio({ url }: { url: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
     
    setErr("");
    let destroy = () => {};
    const isHls = /\.m3u8(\?|$)/i.test(url);
    if (isHls && !el.canPlayType("application/vnd.apple.mpegurl")) {
      void import("hls.js").then(({ default: Hls }) => {
        if (!Hls.isSupported()) return setErr("Questo browser non riesce a leggere questa radio.");
        const h = new Hls();
        h.loadSource(url);
        h.attachMedia(el);
        h.on(Hls.Events.MANIFEST_PARSED, () => void el.play().catch(() => {}));
        h.on(Hls.Events.ERROR, (_e, d) => d.fatal && setErr("La radio non risponde in questo momento."));
        destroy = () => h.destroy();
      });
    } else {
      el.src = url;
      void el.play().catch(() => {});
    }
    return () => destroy();
  }, [url]);
  return (
    <>
      <audio ref={ref} controls className="w-full" onError={() => setErr("Questa radio non si può ascoltare qui: forse trasmette solo in modo non sicuro (http) o è spenta.")} />
      {err && <p className="text-[0.85em] text-critical">{err}</p>}
    </>
  );
}
