"use client";

import { useEffect, useRef } from "react";
import { useHub } from "@/lib/store";
import { agenda } from "@/lib/agenda";
import { alertSound, pushMoment } from "@/lib/moments";

/** «Tra 10 minuti»: un momento poco prima di ogni appuntamento con orario di oggi. */
export default function UpcomingMoments() {
  const { state } = useHub();
  const ref = useRef(state);
  useEffect(() => {
    ref.current = state;
  }, [state]);

  useEffect(() => {
    const check = () => {
      const now = new Date();
      const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      for (const i of agenda(ref.current, from, new Date(from.getTime() + 86400000))) {
        if (!i.time || i.done || i.holiday) continue;
        const start = new Date(`${i.date}T${i.time}`).getTime();
        const mins = Math.round((start - now.getTime()) / 60000);
        const key = `hub:momento:${i.key}`;
        if (mins > 0 && mins <= 10 && !sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          alertSound();
          pushMoment({ kind: i.sport ? "sport" : "evento", title: i.title, body: `Tra ${mins} ${mins === 1 ? "minuto" : "minuti"}${i.location ? ` · ${i.location}` : ""}`, href: i.sport ? "/sport" : "/calendario" });
        }
      }
    };
    const first = setTimeout(check, 3000);
    const t = setInterval(check, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  return null;
}
