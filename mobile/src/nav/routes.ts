/** Indirizzi e schede dell'app iPhone. Gli indirizzi sono gli stessi dell'app web (/sport/partita?id=…). */

export interface Route {
  key: string;
  path: string;
  query: Record<string, string>;
}

let seq = 0;
export function makeRoute(href: string): Route {
  const u = new URL(href, "https://hub.local");
  const query: Record<string, string> = {};
  u.searchParams.forEach((v, k) => (query[k] = v));
  const path = u.pathname.replace(/\/+$/, "") || "/";
  return { key: `r${++seq}-${path}`, path, query };
}

export function routeHref(r: Pick<Route, "path" | "query">): string {
  const qs = new URLSearchParams(r.query).toString();
  return r.path + (qs ? `?${qs}` : "");
}

export type TabId = string;

/** Sezioni che possono stare nella barra in basso (il resto è in «Altro»). */
export const TAB_CANDIDATES = ["/", "/calendario", "/attivita", "/notizie", "/borsa", "/portafogli", "/budget", "/sport", "/note", "/spesa", "/salute", "/posta", "/radio", "/video", "/ascolta", "/giochi", "/chat"];
export const DEFAULT_TABS = ["/", "/calendario", "/attivita", "/notizie"];
const TABS_KEY = "hub-m:schede";

export function loadTabs(): string[] {
  try {
    const t = JSON.parse(localStorage.getItem(TABS_KEY) ?? "null") as string[] | null;
    if (Array.isArray(t) && t.length === 4 && t.every((x) => TAB_CANDIDATES.includes(x))) return t;
  } catch {
    /* predefinite */
  }
  return DEFAULT_TABS;
}
export function saveTabs(t: string[]) {
  localStorage.setItem(TABS_KEY, JSON.stringify(t));
}

/** Indirizzi di primo livello di una sezione (per sapere a quale scheda appartiene una pagina). */
export function sectionOf(path: string): string {
  if (path === "/") return "/";
  const seg = "/" + path.split("/")[1];
  if (seg === "/media") return "/video";
  return seg;
}
