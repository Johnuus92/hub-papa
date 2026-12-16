"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Foglio modale iOS: sale dal basso, si chiude trascinandolo in giù (dalla maniglia,
 * dalla barra in alto o dal contenuto quando è già in cima) o toccando lo sfondo.
 * «large» copre quasi tutto lo schermo e rimpicciolisce l'app dietro; «medium» arriva a metà.
 */
export default function Sheet({
  open,
  onClose,
  title,
  left,
  right,
  detent = "large",
  children,
  noPadding,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  detent?: "large" | "medium" | "auto";
  children: ReactNode;
  noPadding?: boolean;
}) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; t: number; fromBody: boolean } | null>(null);
  const [dy, setDy] = useState(0);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- apertura animata
      setMounted(true);
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(r);
    }
    setShown(false);
    setDy(0);
    const t = setTimeout(() => setMounted(false), 450);
    return () => clearTimeout(t);
  }, [open]);

  // l'app dietro si rimpicciolisce (solo per i fogli grandi)
  useEffect(() => {
    if (!shown || detent !== "large") return;
    const root = document.documentElement;
    const n = Number(root.dataset.sheets ?? 0) + 1;
    root.dataset.sheets = String(n);
    return () => {
      const m = Number(root.dataset.sheets ?? 1) - 1;
      if (m <= 0) delete root.dataset.sheets;
      else root.dataset.sheets = String(m);
    };
  }, [shown, detent]);

  useEffect(() => {
    const el = sheet.current;
    if (!el || !mounted) return;
    const start = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      const inBody = body.current?.contains(target) ?? false;
      if (inBody && (body.current!.scrollTop > 0 || target.closest("input,textarea,[data-no-drag]"))) return;
      drag.current = { y: e.touches[0].clientY, dy: 0, t: e.timeStamp, fromBody: inBody };
    };
    const move = (e: TouchEvent) => {
      const d = drag.current;
      if (!d) return;
      const delta = e.touches[0].clientY - d.y;
      if (d.fromBody && delta < 0) {
        drag.current = null;
        return;
      }
      if (delta > 0) e.preventDefault();
      d.dy = Math.max(0, delta);
      setDy(d.dy);
    };
    const end = (e: TouchEvent) => {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      const v = d.dy / Math.max(1, e.timeStamp - d.t);
      if (d.dy > 120 || (v > 0.6 && d.dy > 30)) closeRef.current();
      else setDy(0);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
    };
  }, [mounted]);

  if (!mounted) return null;
  const height = detent === "large" ? "calc(100dvh - var(--safe-top) - 10px)" : detent === "medium" ? "52dvh" : undefined;
  return createPortal(
    <>
      <div className="sheet-backdrop" style={{ opacity: shown ? Math.max(0, 1 - dy / 400) : 0 }} onClick={onClose} />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        className="sheet"
        style={{
          height,
          maxHeight: "calc(100dvh - var(--safe-top) - 10px)",
          transform: shown ? `translateY(${dy}px)` : "translateY(100%)",
          transition: drag.current ? "none" : undefined,
        }}
      >
        <div className="flex shrink-0 justify-center pb-1 pt-[6px]">
          <div className="grabber" />
        </div>
        {(title || left || right) && (
          <div className="relative flex h-11 shrink-0 items-center px-4">
            <div className="relative z-10 text-tint">{left}</div>
            <div className="pointer-events-none absolute inset-x-20 truncate text-center t-headline">{title}</div>
            <div className="relative z-10 ml-auto text-tint">{right}</div>
          </div>
        )}
        <div ref={body} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${noPadding ? "" : "pb-[calc(var(--safe-bottom)+1.5rem)]"}`}>
          {children}
        </div>
      </div>
    </>,
    document.body,
  );
}
