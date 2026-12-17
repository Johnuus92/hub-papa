"use client";

import { ChevronLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useNav, useRoute } from "@m/nav/Navigator";
import { usePlayer } from "@/lib/player";

interface Props {
  title: string;
  /** titolo grande che si riduce nella barra quando si scorre (schermate principali) */
  large?: boolean;
  /** pulsanti a destra nella barra */
  right?: ReactNode;
  /** al posto del pulsante «indietro» */
  left?: ReactNode;
  /** sotto il titolo grande (es. campo di ricerca, controllo a segmenti) */
  header?: ReactNode;
  /** resta fissato sotto la barra mentre si scorre (es. segmenti) */
  sticky?: ReactNode;
  onRefresh?: () => Promise<unknown> | void;
  children: ReactNode;
  /** niente scorrimento: il contenuto gestisce da sé lo spazio (mappe, giochi a schermo intero) */
  fixed?: boolean;
  /** barra inferiore propria della schermata (sopra la barra delle schede) */
  toolbar?: ReactNode;
  className?: string;
}

const BAR = 44;

export default function Screen({ title, large, right, left, header, sticky, onRefresh, children, fixed, toolbar, className }: Props) {
  const nav = useNav();
  const { route, depth, tab } = useRoute();
  const stack = nav.state.stacks[tab] ?? [];
  const prevKey = depth > 0 ? stack[depth - 1]?.key : null;
  const prevTitle = prevKey ? nav.titleOf(prevKey) : "";
  const scroller = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const [solid, setSolid] = useState(false);
  const [showSmall, setShowSmall] = useState(!large);
  const { item } = usePlayer();

  useEffect(() => nav.setTitle(route.key, title), [nav, route.key, title]);
  useEffect(() => {
    nav.registerScroller(route.key, scroller.current);
    return () => nav.registerScroller(route.key, null);
  }, [nav, route.key]);

  const onScroll = useCallback(() => {
    const y = scroller.current?.scrollTop ?? 0;
    const th = titleRef.current?.offsetHeight ?? 0;
    setSolid(y > (large ? th - 4 : 0));
    if (large) setShowSmall(y > th - 10);
  }, [large]);

  // trascina per aggiornare
  const ptr = usePullToRefresh(scroller, onRefresh);

  const bottomPad = `calc(var(--tabbar-h) + ${item ? 64 : 0}px + ${toolbar ? 50 : 0}px + 1.5rem)`;
  const back =
    left ??
    (depth > 0 ? (
      <button onClick={() => nav.pop()} className="btn-plain -ml-2 flex h-11 max-w-[42vw] items-center pr-2" aria-label={`Indietro${prevTitle ? `, ${prevTitle}` : ""}`}>
        <ChevronLeft size={30} strokeWidth={2.4} className="shrink-0" />
        <span className="-ml-1 truncate">{prevTitle || "Indietro"}</span>
      </button>
    ) : null);

  return (
    <div className={`absolute inset-0 ${className ?? ""}`}>
      <div className="navbar" data-solid={solid || !!sticky}>
        <div className="relative flex items-center px-4" style={{ height: BAR }}>
          <div className="relative z-10 flex min-w-0 items-center">{back}</div>
          <div className="navbar-title pointer-events-none absolute inset-x-24 truncate text-center t-headline" style={{ opacity: showSmall ? 1 : 0 }} aria-hidden={!showSmall}>
            {title}
          </div>
          <div className="relative z-10 ml-auto flex items-center gap-4 text-tint">{right}</div>
        </div>
        {sticky && <div className="px-4 pb-2">{sticky}</div>}
      </div>
      {fixed ? (
        <div className="absolute inset-x-0 bottom-0" style={{ top: `calc(var(--safe-top) + ${BAR}px${sticky ? " + 44px" : ""})`, paddingBottom: bottomPad }}>
          {children}
        </div>
      ) : (
        <div ref={scroller} className="scroller" onScroll={onScroll}>
          <div style={{ paddingTop: `calc(var(--safe-top) + ${BAR}px${sticky ? " + 44px" : ""})`, paddingBottom: bottomPad, transform: ptr.offset ? `translateY(${ptr.offset}px)` : undefined, transition: ptr.dragging ? "none" : "transform 0.35s var(--ios-ease)" }}>
            {onRefresh && (
              <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ top: `calc(var(--safe-top) + ${BAR}px - 34px)`, opacity: Math.min(1, ptr.offset / 50) }}>
                <Spinner spinning={ptr.refreshing} progress={Math.min(1, ptr.offset / 70)} />
              </div>
            )}
            {large && (
              <div ref={titleRef} className="px-4 pb-2 pt-0.5">
                <h1 className="t-large">{title}</h1>
              </div>
            )}
            {header && <div className="px-4 pb-3">{header}</div>}
            {children}
          </div>
        </div>
      )}
      {toolbar && (
        <div className="absolute inset-x-0 z-30 flex h-[50px] items-center justify-between border-t-[0.5px] border-ios-sep bg-[var(--ios-bar)] px-4 backdrop-blur-xl" style={{ bottom: `calc(var(--tabbar-h) + ${item ? 64 : 0}px)` }}>
          {toolbar}
        </div>
      )}
    </div>
  );
}

/** Indicatore di attività iOS (8 stecche). */
export function Spinner({ spinning = true, progress = 1, size = 20 }: { spinning?: boolean; progress?: number; size?: number }) {
  return (
    <div className={spinning ? "ios-spinner" : "relative"} style={{ width: size, height: size }}>
      {Array.from({ length: 8 }, (_, i) => (
        <i
          key={i}
          style={{
            position: "absolute",
            left: size / 2 - 1,
            top: 0,
            width: 2,
            height: size * 0.3,
            borderRadius: 1,
            background: "var(--ios-label2)",
            transformOrigin: `1px ${size / 2}px`,
            transform: `rotate(${i * 45}deg)`,
            opacity: spinning ? 1 - i * 0.1 : i / 8 < progress ? 0.9 : 0,
          }}
        />
      ))}
    </div>
  );
}

function usePullToRefresh(ref: React.RefObject<HTMLDivElement | null>, onRefresh?: () => Promise<unknown> | void) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const cb = useRef(onRefresh);
  useEffect(() => {
    cb.current = onRefresh;
  }, [onRefresh]);
  const has = !!onRefresh;
  useEffect(() => {
    const el = ref.current;
    if (!el || !has) return;
    let startY: number | null = null;
    let cur = 0;
    let busy = false;
    const start = (e: TouchEvent) => {
      if (busy || el.scrollTop > 0) return;
      startY = e.touches[0].clientY;
    };
    const move = (e: TouchEvent) => {
      if (startY === null) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0 || el.scrollTop > 0) {
        if (cur) {
          cur = 0;
          setOffset(0);
        }
        return;
      }
      e.preventDefault();
      cur = Math.min(120, dy * 0.5);
      setDragging(true);
      setOffset(cur);
    };
    const end = async () => {
      if (startY === null) return;
      startY = null;
      setDragging(false);
      if (cur >= 64 && cb.current) {
        busy = true;
        setRefreshing(true);
        setOffset(54);
        try {
          await cb.current();
        } finally {
          await new Promise((r) => setTimeout(r, 400));
          busy = false;
          setRefreshing(false);
          setOffset(0);
        }
      } else setOffset(0);
      cur = 0;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
    };
  }, [ref, has]);
  return { offset, dragging, refreshing };
}
