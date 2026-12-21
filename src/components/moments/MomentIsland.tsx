"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CalendarClock, CheckCheck, MessageCircle, PlaySquare, Timer, Trophy, type LucideIcon, Package, Crown } from "lucide-react";
import { onMoment, type Moment, type MomentKind } from "@/lib/moments";

const LOOK: Record<MomentKind, { Icon: LucideIcon; tone: string }> = {
  evento: { Icon: CalendarClock, tone: "var(--info)" },
  sport: { Icon: Trophy, tone: "var(--success)" },
  timer: { Icon: Timer, tone: "var(--danger)" },
  media: { Icon: PlaySquare, tone: "var(--danger)" },
  chat: { Icon: MessageCircle, tone: "var(--chart-7)" },
  fatto: { Icon: CheckCheck, tone: "var(--success)" },
  info: { Icon: Bell, tone: "var(--warning)" },
  pacco: { Icon: Package, tone: "var(--chart-2)" },
  scacchi: { Icon: Crown, tone: "var(--warning)" },
};
// quanto resta aperta (richiesta: più a lungo); un po' meno se ce ne sono altre in coda
const SHOW_MS = 12000;
const SHOW_MS_QUEUED = 8000;

type Phase = "chiuso" | "nasce" | "aperto" | "rientra";

/**
 * Pillola nera in alto al centro: nasce piccola, si allarga con una molla morbida,
 * mostra il momento per qualche secondo e rientra. Più momenti arrivano uno dopo l'altro.
 */
export default function MomentIsland() {
  const router = useRouter();
  const [queue, setQueue] = useState<Moment[]>([]);
  const [phase, setPhase] = useState<Phase>("chiuso");
  const [hover, setHover] = useState(false);
  const cur = queue[0];
  const timers = useRef<number[]>([]);

  useEffect(() => onMoment((m) => setQueue((q) => (q.some((x) => x.title === m.title && x.body === m.body) ? q : [...q, m].slice(-6)))), []);

  useEffect(() => {
    if (!cur || hover) return;
    const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
    if (phase === "chiuso") {
      // un fotogramma nello stato piccolo, poi si apre: così la transizione parte davvero
      later(20, () => setPhase("nasce"));
    } else if (phase === "nasce") {
      later(40, () => setPhase("aperto"));
    } else if (phase === "aperto") {
      later(queue.length > 1 ? SHOW_MS_QUEUED : SHOW_MS, () => setPhase("rientra"));
    } else if (phase === "rientra") {
      later(420, () => {
        setQueue((q) => q.slice(1));
        setPhase("chiuso");
      });
    }
    const ts = timers.current;
    return () => {
      ts.forEach(clearTimeout);
      timers.current = [];
    };
  }, [cur, phase, hover, queue.length]);

  if (!cur) return null;
  const look = LOOK[cur.kind];
  const tone = cur.tone ?? look.tone;
  const open = phase === "aperto";
  const leave = () => setPhase("rientra");

  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[75] flex justify-center" aria-live="polite">
      <button
        className="moment pointer-events-auto relative flex items-center overflow-hidden text-left text-foreground"
        data-open={open}
        data-leave={phase === "rientra"}
        style={{ ["--tone" as string]: tone }}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={() => {
          if (cur.href) router.push(cur.href);
          leave();
        }}
        aria-label={`${cur.title}${cur.body ? `: ${cur.body}` : ""}`}
      >
        <span className="moment-glow" aria-hidden />
        <span className="moment-icon relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full" aria-hidden>
          <look.Icon size={18} />
        </span>
        <span className="moment-text relative min-w-0 flex-1">
          <span className="block truncate font-semibold leading-tight">{cur.title}</span>
          {cur.body && <span className="block truncate text-[0.85em] leading-tight text-muted">{cur.body}</span>}
        </span>
        {queue.length > 1 && <span className="moment-text relative ml-2 rounded-full bg-[var(--badge-neutral-bg)] px-2 text-[0.75em] text-[var(--badge-neutral-text)]">+{queue.length - 1}</span>}
      </button>
    </div>
  );
}
