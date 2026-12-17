"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";

/* Menu azioni, avvisi, menu contestuali e messaggi brevi: si aprono da qualsiasi punto con una funzione. */

export interface SheetAction {
  label: string;
  icon?: LucideIcon;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

type Overlay =
  | { id: number; kind: "actions"; title?: string; message?: string; actions: SheetAction[] }
  | { id: number; kind: "alert"; title: string; message?: string; buttons: { label: string; style?: "cancel" | "destructive" | "default"; value: string }[]; input?: { placeholder?: string; value?: string }; resolve: (v: { button: string; text: string }) => void }
  | { id: number; kind: "menu"; rect: DOMRect; actions: SheetAction[]; preview?: ReactNode }
  | { id: number; kind: "toast"; text: string; icon?: LucideIcon };

let items: Overlay[] = [];
let n = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const add = (o: Overlay) => {
  items = [...items, o];
  emit();
};
const remove = (id: number) => {
  items = items.filter((o) => o.id !== id);
  emit();
};

/** Menu azioni dal basso (UIAlertController .actionSheet). */
export function actionSheet(opts: { title?: string; message?: string; actions: SheetAction[] }) {
  add({ id: ++n, kind: "actions", ...opts });
}

/** Avviso con conferma (UIAlertController .alert). */
export function confirm(opts: { title: string; message?: string; ok?: string; destructive?: boolean; cancel?: string }): Promise<boolean> {
  return new Promise((resolve) =>
    add({
      id: ++n,
      kind: "alert",
      title: opts.title,
      message: opts.message,
      buttons: [
        { label: opts.cancel ?? "Annulla", style: "cancel", value: "no" },
        { label: opts.ok ?? "OK", style: opts.destructive ? "destructive" : "default", value: "ok" },
      ],
      resolve: (v) => resolve(v.button === "ok"),
    }),
  );
}

/** Avviso semplice con un solo pulsante. */
export function notice(title: string, message?: string): Promise<void> {
  return new Promise((resolve) => add({ id: ++n, kind: "alert", title, message, buttons: [{ label: "OK", style: "cancel", value: "ok" }], resolve: () => resolve() }));
}

/** Avviso con un campo di testo. Restituisce null se si annulla. */
export function prompt(opts: { title: string; message?: string; placeholder?: string; value?: string; ok?: string }): Promise<string | null> {
  return new Promise((resolve) =>
    add({
      id: ++n,
      kind: "alert",
      title: opts.title,
      message: opts.message,
      input: { placeholder: opts.placeholder, value: opts.value },
      buttons: [
        { label: "Annulla", style: "cancel", value: "no" },
        { label: opts.ok ?? "OK", style: "default", value: "ok" },
      ],
      resolve: (v) => resolve(v.button === "ok" ? v.text : null),
    }),
  );
}

/** Menu contestuale (tocco prolungato) vicino all'elemento. */
export function contextMenu(el: Element | null, actions: SheetAction[], preview?: ReactNode) {
  if (!el) return actionSheet({ actions });
  add({ id: ++n, kind: "menu", rect: el.getBoundingClientRect(), actions, preview });
}

/** Messaggio breve al centro (stile HUD), sparisce da solo. */
export function toast(text: string, icon?: LucideIcon) {
  const id = ++n;
  add({ id, kind: "toast", text, icon });
  setTimeout(() => remove(id), 1700);
}

export function OverlayHost() {
  const list = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => items,
    () => items,
  );
  const [ready, setReady] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- i portali servono il documento
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return createPortal(
    <>
      {list.map((o) =>
        o.kind === "actions" ? (
          <ActionSheetView key={o.id} o={o} />
        ) : o.kind === "alert" ? (
          <AlertView key={o.id} o={o} />
        ) : o.kind === "menu" ? (
          <MenuView key={o.id} o={o} />
        ) : (
          <div key={o.id} className="anim-pop pointer-events-none fixed left-1/2 top-[40%] z-[400] flex min-w-40 max-w-[70vw] -translate-x-1/2 flex-col items-center gap-2 rounded-2xl bg-[rgb(30_30_30/0.82)] px-6 py-5 text-center text-white backdrop-blur-xl">
            {o.icon && <o.icon size={34} />}
            <span className="t-callout font-medium">{o.text}</span>
          </div>
        ),
      )}
    </>,
    document.body,
  );
}

function useClosing(id: number) {
  const [leaving, setLeaving] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    return () => cancelAnimationFrame(r);
  }, []);
  const close = (after?: () => void) => {
    setLeaving(true);
    setTimeout(() => {
      remove(id);
      after?.();
    }, 280);
  };
  return { open: shown && !leaving, close };
}

function ActionSheetView({ o }: { o: Extract<Overlay, { kind: "actions" }> }) {
  const { open, close } = useClosing(o.id);
  return (
    <>
      <div className="sheet-backdrop" style={{ opacity: open ? 1 : 0, zIndex: 300 }} onClick={() => close()} />
      <div className="fixed inset-x-0 bottom-0 z-[301] flex flex-col gap-2 px-2 pb-[calc(var(--safe-bottom)+8px)]" style={{ transform: open ? "none" : "translateY(110%)", transition: "transform 0.4s var(--ios-ease)" }}>
        <div className="action-sheet-group">
          {(o.title || o.message) && (
            <div className="px-4 py-3.5 text-center text-ios-label2" style={{ boxShadow: "0 0.5px 0 var(--ios-sep)" }}>
              {o.title && <div className="t-foot font-semibold">{o.title}</div>}
              {o.message && <div className="mt-0.5 t-foot">{o.message}</div>}
            </div>
          )}
          {o.actions.map((a, i) => (
            <button key={i} disabled={a.disabled} className={`action-sheet-btn gap-2 disabled:opacity-40 ${a.destructive ? "!text-ios-red" : ""}`} onClick={() => close(a.onPress)}>
              {a.label}
            </button>
          ))}
        </div>
        <div className="action-sheet-group">
          <button className="action-sheet-btn font-semibold" onClick={() => close()}>
            Annulla
          </button>
        </div>
      </div>
    </>
  );
}

function AlertView({ o }: { o: Extract<Overlay, { kind: "alert" }> }) {
  const { open, close } = useClosing(o.id);
  const [text, setText] = useState(o.input?.value ?? "");
  const two = o.buttons.length === 2;
  const answer = (value: string) => close(() => o.resolve({ button: value, text }));
  return (
    <div className="fixed inset-0 z-[350] flex items-center justify-center bg-black/40" style={{ opacity: open ? 1 : 0, transition: "opacity 0.2s" }}>
      <div className="alert" style={{ transform: open ? "none" : "scale(1.15)", transition: "transform 0.3s var(--ios-ease)" }} role="alertdialog">
        <div className="px-4 pb-4 pt-5">
          <div className="t-headline">{o.title}</div>
          {o.message && <div className="mt-1 t-foot">{o.message}</div>}
          {o.input && (
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && answer("ok")}
              placeholder={o.input.placeholder}
              className="mt-3 w-full rounded-md border-[0.5px] border-ios-sep bg-ios-cell px-2 py-1.5 text-[16px] outline-none"
            />
          )}
        </div>
        <div className={two ? "grid grid-cols-2" : "flex flex-col"} style={{ boxShadow: "0 -0.5px 0 var(--ios-sep)" }}>
          {o.buttons.map((b, i) => (
            <button
              key={b.value}
              onClick={() => answer(b.value)}
              className={`min-h-11 px-2 text-[1rem] active:bg-black/5 ${b.style === "destructive" ? "text-ios-red" : "text-ios-blue"} ${b.style === "cancel" && two ? "" : "font-semibold"} ${i > 0 ? (two ? "border-l-[0.5px] border-ios-sep" : "border-t-[0.5px] border-ios-sep") : ""}`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function MenuView({ o }: { o: Extract<Overlay, { kind: "menu" }> }) {
  const { open, close } = useClosing(o.id);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    const h = box.current?.offsetHeight ?? 200;
    const w = box.current?.offsetWidth ?? 250;
    const vh = window.innerHeight;
    let top = o.rect.bottom + 8;
    if (top + h > vh - 90) top = Math.max(60, o.rect.top - h - 8);
    const left = Math.min(Math.max(12, o.rect.left), window.innerWidth - w - 12);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- posizione misurata
    setPos({ top, left });
  }, [o.rect]);
  return (
    <div className="fixed inset-0 z-[320]" onClick={() => close()}>
      <div className="absolute inset-0 bg-black/20 backdrop-blur-[6px]" style={{ opacity: open ? 1 : 0, transition: "opacity 0.25s" }} />
      <div ref={box} className="ctx-menu anim-ctx absolute" style={{ top: pos?.top ?? -999, left: pos?.left ?? 0, transformOrigin: "top left" }} onClick={(e) => e.stopPropagation()}>
        {o.actions.map((a, i) => (
          <button key={i} disabled={a.disabled} onClick={() => close(a.onPress)} className={`flex w-full disabled:opacity-40 items-center justify-between gap-6 px-4 py-[11px] text-left active:bg-black/10 ${a.destructive ? "text-ios-red" : ""} ${i ? "border-t-[0.5px] border-ios-sep" : ""}`}>
            <span>{a.label}</span>
            {a.icon && <a.icon size={19} />}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ——— Riga con azioni a scorrimento (swipe a sinistra / a destra) ——— */

export interface SwipeAction {
  label: string;
  color: string;
  icon?: LucideIcon;
  onPress: () => void;
}

export function SwipeRow({ children, right = [], left = [], className }: { children: ReactNode; right?: SwipeAction[]; left?: SwipeAction[]; className?: string }) {
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const st = useRef<{ x0: number; y0: number; base: number; dir: boolean | null } | null>(null);
  const W = 76;
  const maxR = right.length * W;
  const maxL = left.length * W;
  const box = useRef<HTMLDivElement>(null);

  // un'altra riga aperta si chiude quando se ne apre una nuova
  useEffect(() => {
    const close = (e: Event) => {
      if ((e as CustomEvent).detail !== box.current) setX(0);
    };
    window.addEventListener("swiperow", close);
    return () => window.removeEventListener("swiperow", close);
  }, []);

  const onStart = (e: React.TouchEvent) => {
    st.current = { x0: e.touches[0].clientX, y0: e.touches[0].clientY, base: x, dir: null };
  };
  const onMove = (e: React.TouchEvent) => {
    const s = st.current;
    if (!s) return;
    const dx = e.touches[0].clientX - s.x0;
    const dy = e.touches[0].clientY - s.y0;
    if (s.dir === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.dir = Math.abs(dx) > Math.abs(dy) * 1.2;
      if (s.dir) window.dispatchEvent(new CustomEvent("swiperow", { detail: box.current }));
    }
    if (!s.dir) return;
    setDrag(true);
    let nx = s.base + dx;
    if (nx < 0 && !maxR) nx = 0;
    if (nx > 0 && !maxL) nx = 0;
    const lim = nx < 0 ? maxR : maxL;
    if (Math.abs(nx) > lim) nx = Math.sign(nx) * (lim + (Math.abs(nx) - lim) * 0.6);
    setX(nx);
  };
  const onEnd = () => {
    const s = st.current;
    st.current = null;
    setDrag(false);
    if (!s?.dir) return;
    const w = box.current?.offsetWidth ?? 360;
    // scorrimento completo: esegue la prima azione
    if (x < -w * 0.55 && right[0]) {
      setX(-w);
      setTimeout(() => {
        right[0].onPress();
        setX(0);
      }, 220);
      return;
    }
    if (x > w * 0.45 && left[0]) {
      left[0].onPress();
      setX(0);
      return;
    }
    if (x < -maxR / 2) setX(-maxR);
    else if (x > maxL / 2) setX(maxL);
    else setX(0);
  };

  return (
    <div ref={box} className={`row-wrap relative overflow-hidden ${className ?? ""}`}>
      {x < 0 && (
        <div className="swipe-actions" style={{ width: Math.max(maxR, -x) }}>
          {right.map((a, i) => (
            <button
              key={i}
              style={{ background: a.color, flex: 1 }}
              onClick={() => {
                setX(0);
                a.onPress();
              }}
            >
              <span className="flex flex-col items-center gap-0.5">
                {a.icon && <a.icon size={20} />}
                {a.label}
              </span>
            </button>
          ))}
        </div>
      )}
      {x > 0 && (
        <div className="swipe-actions !left-0 !right-auto" style={{ width: Math.max(maxL, x) }}>
          {left.map((a, i) => (
            <button
              key={i}
              style={{ background: a.color, flex: 1 }}
              onClick={() => {
                setX(0);
                a.onPress();
              }}
            >
              <span className="flex flex-col items-center gap-0.5">
                {a.icon && <a.icon size={20} />}
                {a.label}
              </span>
            </button>
          ))}
        </div>
      )}
      <div
        onTouchStart={onStart}
        onTouchMove={onMove}
        onTouchEnd={onEnd}
        onClickCapture={(e) => {
          if (x !== 0) {
            e.stopPropagation();
            e.preventDefault();
            setX(0);
          }
        }}
        style={{ transform: `translate3d(${x}px,0,0)`, transition: drag ? "none" : "transform 0.35s var(--ios-ease)", position: "relative", zIndex: 1 }}
      >
        {children}
      </div>
    </div>
  );
}
