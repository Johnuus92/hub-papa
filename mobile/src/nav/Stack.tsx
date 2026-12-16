"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { RouteProvider, useNav } from "./Navigator";
import type { Route } from "./routes";

const UNDER = -30; // la schermata sotto si sposta del 30% a sinistra (parallasse iOS)
const DUR = 500;

/** Una pila di schermate con le transizioni e il gesto «indietro» dal bordo sinistro. */
export default function Stack({ tab, routes, active, render }: { tab: string; routes: Route[]; active: boolean; render: (r: Route) => ReactNode }) {
  const nav = useNav();
  const box = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLDivElement>());
  const prev = useRef<Route[]>(routes);
  const [leaving, setLeaving] = useState<Route | null>(null);
  const leavingBelow = useRef<string | null>(null);

  const setX = (el: HTMLElement | undefined | null, pct: number | string, anim: boolean) => {
    if (!el) return;
    el.classList.toggle("nav-anim", anim);
    el.style.transform = typeof pct === "number" ? `translate3d(${pct}%,0,0)` : pct;
  };

  // animazioni di entrata e di uscita quando la pila cambia
  useLayoutEffect(() => {
    const before = prev.current;
    prev.current = routes;
    const op = nav.lastOp.current;
    // posizione di riposo: le schermate sotto stanno spostate a sinistra
    routes.slice(0, -2).forEach((r) => setX(els.current.get(r.key), UNDER, false));
    if (before === routes) {
      if (routes.length > 1) setX(els.current.get(routes[routes.length - 2].key), UNDER, false);
      return;
    }
    if (!active) {
      if (routes.length > 1) setX(els.current.get(routes[routes.length - 2].key), UNDER, false);
      setX(els.current.get(routes[routes.length - 1].key), 0, false);
      return;
    }
    const topKey = routes[routes.length - 1].key;
    if (routes.length > before.length && before.every((r, i) => routes[i]?.key === r.key) && op.kind === "push") {
      const top = els.current.get(topKey);
      const under = els.current.get(before[before.length - 1].key);
      setX(top, 100, false);
      top?.classList.add("nav-edge-shadow");
      void top?.offsetWidth;
      setX(top, 0, true);
      setX(under, UNDER, true);
      const t = setTimeout(() => top?.classList.remove("nav-edge-shadow", "nav-anim"), DUR);
      return () => clearTimeout(t);
    }
    if (routes.length < before.length && routes.every((r, i) => before[i]?.key === r.key)) {
      const gone = before[before.length - 1];
      const top = els.current.get(topKey);
      if (op.kind === "pop" && op.animated && before.length - routes.length === 1) {
        leavingBelow.current = topKey;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- la schermata che esce resta visibile durante l'animazione
        setLeaving(gone);
        setX(top, UNDER, false);
        void top?.offsetWidth;
        setX(top, 0, true);
      } else {
        setX(top, 0, false);
      }
      return;
    }
    // sostituzione o cambio non animato
    setX(els.current.get(topKey), 0, false);
    if (routes.length > 1) setX(els.current.get(routes[routes.length - 2].key), UNDER, false);
  }, [routes, active, nav.lastOp]);

  // la schermata che esce scivola a destra, poi si smonta
  useLayoutEffect(() => {
    if (!leaving) return;
    const el = els.current.get(leaving.key);
    el?.classList.add("nav-edge-shadow");
    void el?.offsetWidth;
    setX(el, 100, true);
    const t = setTimeout(() => setLeaving(null), DUR);
    return () => clearTimeout(t);
  }, [leaving]);

  // gesto: trascinare dal bordo sinistro per tornare indietro
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    let start: { x: number; y: number; t: number } | null = null;
    let decided: boolean | null = null;
    let lastX = 0;
    let lastT = 0;
    let vx = 0;
    const width = () => node.clientWidth || window.innerWidth;
    const topEl = () => els.current.get(prev.current[prev.current.length - 1]?.key);
    const underEl = () => els.current.get(prev.current[prev.current.length - 2]?.key);
    const onStart = (e: TouchEvent) => {
      if (!active || prev.current.length < 2 || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX > 28) return;
      start = { x: t.clientX, y: t.clientY, t: e.timeStamp };
      decided = null;
      lastX = t.clientX;
      lastT = e.timeStamp;
      vx = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (decided === null) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        decided = Math.abs(dx) > Math.abs(dy);
        if (!decided) {
          start = null;
          return;
        }
        topEl()?.classList.add("nav-edge-shadow");
      }
      e.preventDefault();
      const dt = e.timeStamp - lastT || 16;
      vx = (t.clientX - lastX) / dt;
      lastX = t.clientX;
      lastT = e.timeStamp;
      const w = width();
      const x = Math.max(0, dx);
      setX(topEl(), `translate3d(${x}px,0,0)`, false);
      setX(underEl(), `translate3d(${(UNDER / 100) * w * (1 - x / w)}px,0,0)`, false);
    };
    const onEnd = () => {
      if (!start || !decided) {
        start = null;
        return;
      }
      const w = width();
      const x = lastX - start.x;
      start = null;
      const top = topEl();
      const under = underEl();
      if (x > w * 0.38 || vx > 0.45) {
        setX(top, 100, true);
        setX(under, 0, true);
        setTimeout(() => {
          top?.classList.remove("nav-edge-shadow");
          nav.pop({ animated: false });
        }, 330);
      } else {
        setX(top, 0, true);
        setX(under, UNDER, true);
        setTimeout(() => top?.classList.remove("nav-edge-shadow"), 330);
      }
    };
    node.addEventListener("touchstart", onStart, { passive: true });
    node.addEventListener("touchmove", onMove, { passive: false });
    node.addEventListener("touchend", onEnd);
    node.addEventListener("touchcancel", onEnd);
    return () => {
      node.removeEventListener("touchstart", onStart);
      node.removeEventListener("touchmove", onMove);
      node.removeEventListener("touchend", onEnd);
      node.removeEventListener("touchcancel", onEnd);
    };
  }, [active, nav]);

  const shown = leaving ? [...routes, leaving] : routes;
  return (
    <div ref={box} className="nav-stack" style={{ visibility: active ? "visible" : "hidden", zIndex: active ? 1 : 0 }} aria-hidden={!active}>
      {shown.map((r, i) => {
        const isTop = i === shown.length - 1;
        const visible = isTop || i === shown.length - 2;
        return (
          <div
            key={r.key}
            ref={(el) => {
              if (el) els.current.set(r.key, el);
              else els.current.delete(r.key);
            }}
            className="nav-screen"
            data-under={!isTop}
            style={{ visibility: visible ? undefined : "hidden", zIndex: i + 1 }}
          >
            <RouteProvider value={{ route: r, depth: routes.indexOf(r), tab, active: active && isTop && r !== leaving }}>{render(r)}</RouteProvider>
          </div>
        );
      })}
    </div>
  );
}
