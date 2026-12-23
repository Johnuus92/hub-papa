import type { HubState } from "./types";

/** Elenchi che l'hub riempie e svuota da solo (o che cambiano di continuo): non si recuperano. */
const VOLATILE = new Set(["sport.fixtures", "shared.incoming", "radio.recent", "notifications.notified", "notifications.dismissed", "games.progress", "usage", "aiUsage", "layout", "settings", "interests", "gtasks"]);

const LABELS: Record<string, [one: string, many: string]> = {
  "budget.transactions": ["movimento", "movimenti"],
  "budget.categories": ["categoria del budget", "categorie del budget"],
  "work.tasks": ["attività o abitudine", "attività e abitudini"],
  "work.notes": ["nota", "note"],
  "notifications.deadlines": ["scadenza o abbonamento", "scadenze e abbonamenti"],
  "games.results": ["risultato dei giochi", "risultati dei giochi"],
  "sport.favs": ["preferito dello sport", "preferiti dello sport"],
  "sport.teams": ["squadra", "squadre"],
  "pages.list": ["pagina", "pagine"],
  "portfolios.portfolios": ["portafoglio", "portafogli"],
  "portfolios.assets": ["titolo in portafoglio", "titoli in portafoglio"],
  "portfolios.trades": ["operazione", "operazioni"],
  "job.entries": ["giorno di ferie o turno", "giorni di ferie e turni"],
  "news.sources": ["fonte di notizie", "fonti di notizie"],
  "media.channels": ["canale video", "canali video"],
  "media.podcasts": ["podcast", "podcast"],
  "radio.favs": ["radio preferita", "radio preferite"],
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const idOf = (v: unknown) => (isObj(v) && (typeof (v.id ?? v.key) === "string" || typeof (v.id ?? v.key) === "number") ? String(v.id ?? v.key) : null);

/**
 * Riporta in `current` gli elementi che ci sono in `old` e ora mancano; ciò che c'è già resta com'è.
 * Con `min` si interviene solo sugli elenchi a cui mancano almeno quel numero di elementi.
 */
export function addMissing(old: HubState, current: HubState, min = 1): { state: HubState; added: Record<string, number> } {
  const added: Record<string, number> = {};
  const walk = (o: unknown, c: unknown, path: string): unknown => {
    if (VOLATILE.has(path)) return c;
    if (Array.isArray(o) && Array.isArray(c)) {
      if (!o.length || [...o, ...c].some((x) => idOf(x) === null)) return c;
      const have = new Set(c.map(idOf));
      const missing = o.filter((x) => !have.has(idOf(x)));
      if (!missing.length || missing.length < min) return c;
      added[path] = missing.length;
      return [...c, ...missing];
    }
    if (!isObj(o) || !isObj(c)) return c;
    if (path === "games.results") {
      const missing = Object.keys(o).filter((k) => !(k in c));
      if (!missing.length || missing.length < min) return c;
      added[path] = missing.length;
      return { ...Object.fromEntries(missing.map((k) => [k, o[k]])), ...c };
    }
    let out = c;
    for (const k of Object.keys(o)) {
      const v = walk(o[k], c[k], path ? `${path}.${k}` : k);
      if (v !== c[k]) out = { ...out, [k]: v };
    }
    return out;
  };
  return { state: walk(old, current, "") as HubState, added };
}

/** «3 movimenti, 1 nota» */
export function describeAdded(added: Record<string, number>): string {
  let other = 0;
  const parts: string[] = [];
  for (const [path, n] of Object.entries(added)) {
    const l = LABELS[path];
    if (l) parts.push(`${n} ${l[n === 1 ? 0 : 1]}`);
    else other += n;
  }
  if (other) parts.push(other === 1 ? "1 altro elemento" : `${other} altri elementi`);
  return parts.join(", ");
}
