"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { makeRoute, routeHref, sectionOf, type Route } from "./routes";

/**
 * Navigazione in stile iOS: una pila di schermate per ogni scheda della barra in basso.
 * Spingere una schermata la fa entrare da destra; si torna indietro col pulsante in alto
 * o trascinando dal bordo sinistro (la schermata sotto resta visibile durante il gesto).
 * Cambiando scheda ogni pila resta dov'era, come nelle app di sistema.
 */

export interface NavState {
  tab: string; // indirizzo radice della scheda attiva ("/altro" per Altro)
  stacks: Record<string, Route[]>;
}

interface NavApi {
  state: NavState;
  tabs: string[];
  push: (href: string) => void;
  pop: (opts?: { animated?: boolean }) => void;
  popToRoot: (tab?: string) => void;
  replace: (href: string) => void;
  switchTab: (tab: string) => void;
  setTitle: (key: string, title: string) => void;
  titleOf: (key: string) => string;
  /** ultima azione, per le animazioni della pila */
  lastOp: React.RefObject<{ kind: "push" | "pop" | "none"; animated: boolean }>;
  registerScroller: (key: string, el: HTMLElement | null) => void;
  scrollTop: (key: string) => void;
}

const Ctx = createContext<NavApi | null>(null);
const RouteCtx = createContext<{ route: Route; depth: number; tab: string; active: boolean } | null>(null);

export function useNav() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useNav fuori dal Navigator");
  return c;
}
/** La schermata in cui ci si trova: indirizzo, parametri e profondità nella pila. */
export function useRoute() {
  const c = useContext(RouteCtx);
  if (!c) throw new Error("useRoute fuori da una schermata");
  return c;
}
export const RouteProvider = RouteCtx.Provider;

function initialState(tabs: string[]): NavState {
  const stacks: Record<string, Route[]> = {};
  for (const t of tabs) stacks[t] = [makeRoute(t)];
  stacks["/altro"] = [makeRoute("/altro")];
  if (typeof window === "undefined") return { tab: tabs[0], stacks };
  const here = window.location.pathname + window.location.search;
  const r = makeRoute(here);
  const sec = sectionOf(r.path);
  if (r.path === "/") return { tab: "/", stacks };
  if (tabs.includes(r.path) && !Object.keys(r.query).length) return { tab: r.path, stacks };
  if (r.path === "/altro") return { tab: "/altro", stacks };
  if (tabs.includes(sec)) {
    stacks[sec] = sec === r.path ? [r] : [makeRoute(sec), r];
    return { tab: sec, stacks };
  }
  stacks["/altro"] = [makeRoute("/altro"), r];
  return { tab: "/altro", stacks };
}

export function NavigatorProvider({ tabs, children }: { tabs: string[]; children: ReactNode }) {
  const [state, setState] = useState<NavState>(() => initialState(tabs));
  const titles = useRef(new Map<string, string>());
  const [, bumpTitles] = useState(0);
  const scrollers = useRef(new Map<string, HTMLElement>());
  const lastOp = useRef<{ kind: "push" | "pop" | "none"; animated: boolean }>({ kind: "none", animated: false });
  const busy = useRef(0);

  // le schede possono cambiare (Impostazioni › Barra in basso)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- allinea le pile alle schede scelte
    setState((s) => {
      const stacks = { ...s.stacks };
      for (const t of tabs) if (!stacks[t]) stacks[t] = [makeRoute(t)];
      const tab = tabs.includes(s.tab) || s.tab === "/altro" ? s.tab : tabs[0];
      return { tab, stacks };
    });
  }, [tabs]);

  const top = state.stacks[state.tab]?.[state.stacks[state.tab].length - 1];
  // l'indirizzo nella barra segue la schermata visibile (utile per i collegamenti e le ricariche)
  useEffect(() => {
    if (!top) return;
    const href = routeHref(top);
    if (window.location.pathname + window.location.search !== href) window.history.replaceState(window.history.state, "", href);
  }, [top]);

  const push = useCallback((href: string) => {
    const now = Date.now();
    if (now - busy.current < 350) return; // doppio tocco
    busy.current = now;
    const r = makeRoute(href);
    lastOp.current = { kind: "push", animated: true };
    setState((s) => {
      // una sezione principale che ha la sua scheda: si va lì
      if (s.tab !== r.path && s.stacks[r.path] && r.path !== "/altro" && !Object.keys(r.query).length && tabsHas(s, r.path)) {
        lastOp.current = { kind: "none", animated: false };
        return { ...s, tab: r.path };
      }
      const stack = s.stacks[s.tab];
      const cur = stack[stack.length - 1];
      if (routeHref(cur) === routeHref(r)) return s;
      return { ...s, stacks: { ...s.stacks, [s.tab]: [...stack, r] } };
    });
  }, []);

  const replace = useCallback((href: string) => {
    const r = makeRoute(href);
    lastOp.current = { kind: "none", animated: false };
    setState((s) => {
      const stack = s.stacks[s.tab];
      return { ...s, stacks: { ...s.stacks, [s.tab]: [...stack.slice(0, -1), r] } };
    });
  }, []);

  const pop = useCallback((opts?: { animated?: boolean }) => {
    lastOp.current = { kind: "pop", animated: opts?.animated ?? true };
    setState((s) => {
      const stack = s.stacks[s.tab];
      if (stack.length <= 1) return s;
      return { ...s, stacks: { ...s.stacks, [s.tab]: stack.slice(0, -1) } };
    });
  }, []);

  const popToRoot = useCallback((tab?: string) => {
    lastOp.current = { kind: "pop", animated: true };
    setState((s) => {
      const t = tab ?? s.tab;
      const stack = s.stacks[t];
      if (!stack || stack.length <= 1) return s;
      return { ...s, stacks: { ...s.stacks, [t]: stack.slice(0, 1) } };
    });
  }, []);

  const switchTab = useCallback((tab: string) => {
    lastOp.current = { kind: "none", animated: false };
    setState((s) => (s.tab === tab ? s : { ...s, tab, stacks: s.stacks[tab] ? s.stacks : { ...s.stacks, [tab]: [makeRoute(tab)] } }));
  }, []);

  const setTitle = useCallback((key: string, title: string) => {
    if (titles.current.get(key) === title) return;
    titles.current.set(key, title);
    bumpTitles((n) => n + 1);
  }, []);
  const titleOf = useCallback((key: string) => titles.current.get(key) ?? "", []);

  const registerScroller = useCallback((key: string, el: HTMLElement | null) => {
    if (el) scrollers.current.set(key, el);
    else scrollers.current.delete(key);
  }, []);
  const scrollTop = useCallback((key: string) => {
    scrollers.current.get(key)?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // i collegamenti interni (anche quelli dei pezzi riusati dall'app web) aprono una schermata nuova
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.startsWith("/api/")) return;
      e.preventDefault();
      push(url.pathname + url.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [push]);

  // tocco su una notifica con l'app già aperta: il service worker chiede di andare alla pagina
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; url?: string } | null;
      if (d?.type === "hub-open" && d.url?.startsWith("/")) push(d.url);
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, [push]);

  // pezzi riusati dall'app web che navigano col router di Next (router.push): diventano schermate nuove
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    const qs = search?.toString();
    const href = pathname + (qs ? `?${qs}` : "");
    if (!top || href === routeHref(top)) return;
    if (makeRoute(href).path === top.path && routeHref(makeRoute(href)) === routeHref(top)) return;
    push(href);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo quando cambia l'indirizzo
  }, [pathname, search]);

  const api = useMemo<NavApi>(
    () => ({ state, tabs, push, pop, popToRoot, replace, switchTab, setTitle, titleOf, lastOp, registerScroller, scrollTop }),
    [state, tabs, push, pop, popToRoot, replace, switchTab, setTitle, titleOf, registerScroller, scrollTop],
  );
  tabsRef = tabs;
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

let tabsRef: string[] = [];
function tabsHas(_s: NavState, path: string) {
  return tabsRef.includes(path);
}
