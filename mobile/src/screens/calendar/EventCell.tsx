"use client";

import type { CalEvent } from "@/components/calendar/useEvents";
import { useNav } from "@m/nav/Navigator";

/** Riga di un evento: ora a sinistra, barretta del colore del calendario, titolo e calendario. */
export default function EventCell({ e, showDate }: { e: CalEvent; showDate?: boolean }) {
  const nav = useNav();
  const href = e.href ?? null;
  return (
    <button className={`row row-tap !items-stretch ${e.done ? "opacity-50" : ""}`} onClick={() => href && nav.push(href)} disabled={!href} style={{ ["--sep-inset" as string]: "1rem" }}>
      <span className={`w-14 shrink-0 pt-[2px] text-right tabular-nums text-ios-label2 ${e.time || showDate ? "t-sub" : "t-cap2 leading-tight"}`}>
        {showDate ? new Date(e.date + "T12:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : e.time || "tutto il giorno"}
        {e.end && !showDate && <span className="block text-ios-label3">{e.end}</span>}
      </span>
      <span className="w-[3px] shrink-0 self-stretch rounded-full" style={{ background: e.color }} />
      <span className="min-w-0 flex-1">
        <span className={`block ${e.done ? "line-through" : ""}`}>{e.title}</span>
        <span className="block truncate t-sub text-ios-label2">
          {showDate && e.time ? `${e.time} · ` : ""}
          {e.source}
          {e.detail ? ` · ${e.detail}` : ""}
        </span>
      </span>
    </button>
  );
}
