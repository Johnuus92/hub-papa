"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { tipsFor, tourForPath, TOURS, type Tip } from "@/lib/tour";

const EVENT = "hub:tour";
/** Avvia un giro di fumetti (id da TOURS), da qualsiasi punto dell'hub. `all` = anche quelli già visti. */
export const startTour = (id: string, all = true) => window.dispatchEvent(new CustomEvent(EVENT, { detail: { id, all } }));

const PENDING = "hub:tour-pending";
/** Giro da rivedere in un'altra pagina: lo si segna, si cambia pagina e parte appena è pronta. */
export const queueTour = (id: string, path: string) => sessionStorage.setItem(PENDING, `${id}@${path}`);

const PAD = 8;
type Box = { x: number; y: number; w: number; h: number; id?: string };

function safeAll(sel: string): HTMLElement[] {
  try {
    return [...document.querySelectorAll<HTMLElement>(sel)];
  } catch {
    return [];
  }
}

/** Trova l'elemento del fumetto: il primo visibile che corrisponde al selettore. */
function findTarget(t: Tip): HTMLElement | null {
  for (const el of safeAll(t.target)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

/**
 * Fumetti della guida: scuriscono la pagina, illuminano un punto e spiegano a cosa serve.
 * Partono da soli la prima volta che si apre una sezione (o quando arrivano «Novità»),
 * oppure a richiesta da Impostazioni › Guida.
 */
export default function TourHost() {
  const { state, update } = useHub();
  const path = usePathname();
  const [run, setRun] = useState<{ id: string; tips: Tip[]; i: number } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const el = useRef<HTMLElement | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const markSeen = useCallback(
    (tips: Tip[]) =>
      update((s) => ({ ...s, settings: { ...s.settings, tourSeen: [...new Set([...(s.settings.tourSeen ?? []), ...tips.map((t) => t.id)])] } })),
    [update],
  );

  const begin = useCallback((id: string, all: boolean) => {
    const s = stateRef.current;
    // da soli si mostrano solo i fumetti il cui elemento c'è adesso: gli altri restano per quando comparirà
    const tips = tipsFor(id, s, all).filter((t) => all || !!findTarget(t));
    if (tips.length) setRun({ id, tips, i: 0 });
  }, []);

  // a richiesta
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ id: string; all: boolean }>).detail;
      begin(d.id, d.all);
    };
    window.addEventListener(EVENT, h);
    return () => window.removeEventListener(EVENT, h);
  }, [begin]);

  // da soli: la prima volta in una sezione (dopo la configurazione guidata)
  useEffect(() => {
    if (run || !state.settings.onboarded) return;
    const [pending, where] = (sessionStorage.getItem(PENDING) ?? "").split("@");
    if (pending && where === path) {
      sessionStorage.removeItem(PENDING);
      const t = setTimeout(() => begin(pending, true), 900);
      return () => clearTimeout(t);
    }
    if (state.settings.tourOff) return;
    const tour = tourForPath(path, stateRef.current);
    if (!tour) return;
    const t = setTimeout(() => {
      // non sopra la configurazione guidata o un'altra finestra aperta
      if (document.querySelector('[aria-modal="true"]')) return;
      begin(tour.id, false);
    }, 1400);
    return () => clearTimeout(t);
  }, [path, run, state.settings.onboarded, state.settings.tourOff, begin]);

  const tip = run?.tips[run.i];
  const shownId = box && tip && box.id === tip.id ? tip.id : null;
  // un fumetto visto conta come visto anche se si cambia pagina o si ricarica senza confermare
  useEffect(() => {
    if (!shownId) return;
    update((s) => (s.settings.tourSeen?.includes(shownId) ? s : { ...s, settings: { ...s.settings, tourSeen: [...(s.settings.tourSeen ?? []), shownId] } }));
  }, [shownId, update]);

  // posizione dell'elemento illuminato, seguita mentre la pagina scorre o cambia
  useLayoutEffect(() => {
    if (!tip) return;
    let raf = 0;
    let tries = 0;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const target = el.current && el.current.isConnected ? el.current : findTarget(tip);
      if (!target) {
        // l'elemento non c'è (sezione vuota o nascosta): dopo un po' si passa al fumetto dopo
        if (++tries > 90) {
          setBox(null);
          return setRun((r) => (r ? (r.i + 1 < r.tips.length ? { ...r, i: r.i + 1 } : null) : r));
        }
        raf = requestAnimationFrame(measure);
        return;
      }
      el.current = target;
      const r = target.getBoundingClientRect();
      setBox((b) => (b && b.id === tip.id && Math.abs(b.x - r.left) < 0.5 && Math.abs(b.y - r.top) < 0.5 && Math.abs(b.w - r.width) < 0.5 && Math.abs(b.h - r.height) < 0.5 ? b : { x: r.left, y: r.top, w: r.width, h: r.height, id: tip.id }));
      raf = requestAnimationFrame(measure);
    };
    el.current = null;
    const first = findTarget(tip);
    first?.scrollIntoView({ block: "center", behavior: "smooth" });
    measure();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [tip]);

  const close = useCallback(() => {
    if (run) markSeen(run.tips);
    const ended = run;
    setRun(null);
    setBox(null);
    // finito il benvenuto, se la pagina ha il suo giro si continua con quello
    if (ended?.id === "benvenuto") {
      const next = tourForPath(window.location.pathname, stateRef.current);
      if (next && next.id !== "benvenuto") setTimeout(() => begin(next.id, false), 500);
    }
  }, [run, markSeen, begin]);
  const go = useCallback((d: number) => setRun((r) => (r ? (r.i + d >= r.tips.length ? (close(), null) : { ...r, i: Math.max(0, r.i + d) }) : r)), [close]);

  useEffect(() => {
    if (!run) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight" || e.key === "Enter") (e.preventDefault(), go(1));
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [run, go, close]);

  // finché l'elemento non è trovato non si mostra niente (niente fumetto «vuoto» che lampeggia)
  if (!run || !tip || !shownId) return null;
  const tour = TOURS.find((t) => t.id === run.id);
  const last = run.i === run.tips.length - 1;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const spot = box ? { x: box.x - PAD, y: box.y - PAD, w: box.w + PAD * 2, h: box.h + PAD * 2 } : null;
  // fumetto sotto l'elemento se c'è spazio, altrimenti sopra; elementi molto alti (il menu) → di fianco
  const W = Math.min(360, vw - 24);
  const BH = 230;
  let bx = spot ? spot.x + spot.w / 2 - W / 2 : vw / 2 - W / 2;
  let by: number;
  let place: "up" | "down" | "left" | "right";
  const tall = !!spot && spot.h > vh * 0.45;
  if (spot && tall && (spot.x + spot.w + 16 + W < vw || spot.x - 16 - W > 0)) {
    place = spot.x + spot.w + 16 + W < vw ? "left" : "right"; // la freccia punta verso l'elemento
    bx = place === "left" ? spot.x + spot.w + 16 : spot.x - 16 - W;
    by = Math.max(12, Math.min(vh - BH - 12, Math.max(spot.y, 0) + Math.min(spot.h, vh) / 2 - BH / 2));
  } else {
    const below = spot ? spot.y + spot.h + 14 : vh / 2 - 100;
    const placeBelow = !spot || below + BH < vh;
    place = placeBelow ? "up" : "down";
    by = spot ? (placeBelow ? below : Math.max(12, spot.y - 14 - BH + 20)) : below;
  }
  bx = Math.max(12, Math.min(vw - W - 12, bx));
  const arrowX = spot ? Math.max(20, Math.min(W - 20, spot.x + spot.w / 2 - bx)) : W / 2;
  const arrowY = spot ? Math.max(24, Math.min(BH - 40, Math.max(spot.y, 0) + Math.min(spot.h, vh) / 2 - by)) : BH / 2;
  const isNew = !!tip.since && !!state.settings.tourSince && tip.since > state.settings.tourSince;

  return (
    <div className="pointer-events-none fixed inset-0 z-[85] [&>*]:pointer-events-auto" role="dialog" aria-modal="true" aria-label={`Guida: ${tip.title}`}>
      {/* velo: blocca i clic sulla pagina tranne che sull'elemento illuminato (che si può provare subito) */}
      {spot ? (
        <>
          <div className="absolute left-0 right-0 top-0" style={{ height: Math.max(0, spot.y) }} />
          <div className="absolute bottom-0 left-0 right-0" style={{ top: spot.y + spot.h }} />
          <div className="absolute left-0" style={{ top: spot.y, height: spot.h, width: Math.max(0, spot.x) }} />
          <div className="absolute right-0" style={{ top: spot.y, height: spot.h, left: spot.x + spot.w }} />
        </>
      ) : (
        <div className="absolute inset-0" />
      )}
      <div
        className="tour-spot absolute rounded-[16px]"
        style={spot ? { left: spot.x, top: spot.y, width: spot.w, height: spot.h } : { left: vw / 2, top: vh / 2, width: 0, height: 0 }}
      />
      <div key={tip.id} className="tour-bubble absolute" style={{ left: bx, top: by, width: W }}>
        {spot && <span className={`tour-arrow tour-arrow-${place}`} style={place === "left" || place === "right" ? { top: arrowY } : { left: arrowX }} aria-hidden />}
        <div className="flex items-center gap-2 pr-7 text-[0.75em] font-semibold uppercase tracking-[0.14em] text-muted">
          {isNew && <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[0.95em] tracking-normal text-primary-fg">Novità</span>}
          <span className="flex-1">{tour?.label}</span>
          <span>{run.i + 1} / {run.tips.length}</span>
        </div>
        <h3 className="mt-1.5 text-[1.12em] font-semibold leading-snug text-foreground">{tip.title}</h3>
        <p className="mt-1 text-[0.95em] leading-relaxed text-muted">{tip.text}</p>
        <div className="mt-3 flex items-center gap-2">
          <div className="flex flex-1 gap-1" aria-hidden>
            {run.tips.map((t, i) => (
              <span key={t.id} className="h-1.5 rounded-full transition-all duration-500" style={{ width: i === run.i ? 18 : 6, background: i <= run.i ? "var(--accent)" : "rgb(255 255 255 / 0.2)" }} />
            ))}
          </div>
          {run.i > 0 && (
            <button className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--badge-neutral-bg)] text-foreground hover:bg-[var(--progress-track)]" onClick={() => go(-1)} aria-label="Indietro">
              <ArrowLeft size={16} />
            </button>
          )}
          <button className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 font-semibold text-primary-fg hover:bg-primary-hover" onClick={() => go(1)} autoFocus>
            {last ? "Ho capito" : <>Avanti <ArrowRight size={16} /></>}
          </button>
        </div>
        <button className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-foreground" onClick={close} aria-label="Chiudi la guida" title="Salta la guida">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
