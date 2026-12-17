"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, CalendarClock, CheckCheck, Crown, MessageCircle, Package, PlaySquare, Timer, Trophy, type LucideIcon } from "lucide-react";
import { onMoment, type Moment, type MomentKind } from "@/lib/moments";
import { useNav } from "@m/nav/Navigator";

const LOOK: Record<MomentKind, { Icon: LucideIcon; bg: string; app: string }> = {
  evento: { Icon: CalendarClock, bg: "#ff3b30", app: "Calendario" },
  sport: { Icon: Trophy, bg: "#34c759", app: "Sport" },
  timer: { Icon: Timer, bg: "#ff9500", app: "Timer" },
  media: { Icon: PlaySquare, bg: "#ff2d55", app: "Video e podcast" },
  chat: { Icon: MessageCircle, bg: "#5856d6", app: "Chat" },
  fatto: { Icon: CheckCheck, bg: "#34c759", app: "Attività" },
  info: { Icon: Bell, bg: "#ff9500", app: "Hub" },
  pacco: { Icon: Package, bg: "#a2845e", app: "Spedizioni" },
  scacchi: { Icon: Crown, bg: "#af8c3a", app: "Scacchi" },
};

/**
 * Avvisi dell'hub (gli stessi «momenti» dell'app web) mostrati come le notifiche di iOS:
 * il banner scende dall'alto, si tocca per aprire, si spinge su per chiuderlo.
 */
export default function Banner() {
  const nav = useNav();
  const [queue, setQueue] = useState<Moment[]>([]);
  const [shown, setShown] = useState(false);
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  const cur = queue[0];

  useEffect(() => onMoment((m) => setQueue((q) => (q.some((x) => x.title === m.title && x.body === m.body) ? q : [...q, m].slice(-5)))), []);

  useEffect(() => {
    if (!cur) return;
    const a = setTimeout(() => setShown(true), 30);
    const b = setTimeout(() => setShown(false), queue.length > 1 ? 5000 : 7000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [cur, queue.length]);

  useEffect(() => {
    if (shown || !cur) return;
    const t = setTimeout(() => {
      setQueue((q) => q.slice(1));
      setDy(0);
    }, 450);
    return () => clearTimeout(t);
  }, [shown, cur]);

  if (!cur) return null;
  const look = LOOK[cur.kind];
  return (
    <div
      className="fixed inset-x-2 z-[500]"
      style={{ top: "calc(var(--safe-top) + 6px)", transform: shown ? `translateY(${Math.min(0, dy)}px)` : "translateY(-140%)", transition: start.current !== null ? "none" : "transform 0.5s var(--ios-ease)" }}
      onTouchStart={(e) => (start.current = e.touches[0].clientY)}
      onTouchMove={(e) => start.current !== null && setDy(e.touches[0].clientY - start.current)}
      onTouchEnd={() => {
        start.current = null;
        if (dy < -30) setShown(false);
        setDy(0);
      }}
    >
      <button
        className="flex w-full items-center gap-3 rounded-[22px] bg-[rgb(245_245_245/0.88)] p-3 text-left shadow-[0_10px_40px_rgb(0_0_0/0.18)] backdrop-blur-2xl active:scale-[0.98] dark:bg-[rgb(40_40_40/0.88)] [[data-theme=scuro]_&]:bg-[rgb(40_40_40/0.88)]"
        onClick={() => {
          if (cur.href) nav.push(cur.href);
          setShown(false);
        }}
      >
        <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[9px] text-white" style={{ background: cur.tone ?? look.bg }}>
          <look.Icon size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate t-sub font-semibold">{cur.title}</span>
            <span className="shrink-0 t-foot text-ios-label2">ora</span>
          </span>
          {cur.body && <span className="line-clamp-2 t-sub">{cur.body}</span>}
          {!cur.body && <span className="t-sub text-ios-label2">{look.app}</span>}
        </span>
      </button>
    </div>
  );
}
