import type { HubState } from "./types";

/** Confronto profondo tra due valori JSON. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => same(x, bb[i]));
  }
  const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Due stati con gli stessi dati, anche se salvati in momenti diversi. */
export function sameContent(a: HubState, b: HubState): boolean {
  return a === b || same({ ...a, updatedAt: 0 }, { ...b, updatedAt: 0 });
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Elenchi di elementi con un id (o una chiave): si uniscono elemento per elemento. */
function idOf(v: unknown): string | null {
  if (!isObj(v)) return null;
  const id = v.id ?? v.key;
  return typeof id === "string" || typeof id === "number" ? String(id) : null;
}

function mergeList(base: unknown[], local: unknown[], remote: unknown[], localWins: boolean): unknown[] | null {
  const all = [...base, ...local, ...remote];
  if (all.every((x) => typeof x === "string" || typeof x === "number")) {
    // elenchi semplici (per esempio le spedizioni nascoste): aggiunte e tolte da entrambe le parti
    const b = new Set(base), l = new Set(local), r = new Set(remote);
    const first = localWins ? local : remote, second = localWins ? remote : local;
    return [...new Set([...first, ...second])].filter((x) => (l.has(x) && r.has(x)) || !b.has(x));
  }
  if (!all.every((x) => idOf(x) !== null)) return null;
  const map = (l: unknown[]) => new Map(l.map((x) => [idOf(x)!, x]));
  const b = map(base), l = map(local), r = map(remote);
  const out: unknown[] = [];
  const seen = new Set<string>();
  // ordine: quello del lato che ha cambiato l'ordine (di solito chi ha aggiunto in cima)
  const order = [...(localWins ? local : remote), ...(localWins ? remote : local)];
  for (const x of order) {
    const id = idOf(x)!;
    if (seen.has(id)) continue;
    seen.add(id);
    const inB = b.has(id), inL = l.has(id), inR = r.has(id);
    if (inB && (!inL || !inR)) {
      // tolto da una parte: resta tolto, a meno che l'altra parte lo abbia cambiato
      const other = inL ? l.get(id) : r.get(id);
      if (!same(other, b.get(id))) out.push(other);
      continue;
    }
    if (inL && inR) out.push(merge3(b.get(id), l.get(id), r.get(id), localWins));
    else out.push(inL ? l.get(id) : r.get(id));
  }
  return out;
}

/**
 * Unione a tre vie: «base» è l'ultima copia letta dal server, «local» quella di questo dispositivo,
 * «remote» quella appena arrivata dal server (cambiata da un altro dispositivo).
 * Ciò che è cambiato da una sola parte vince; se è cambiato da entrambe vince la modifica più recente.
 */
export function merge3(base: unknown, local: unknown, remote: unknown, localWins: boolean): unknown {
  if (same(local, base)) return remote;
  if (same(remote, base) || same(local, remote)) return local;
  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {};
    const out: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const v = merge3(b[k], local[k], remote[k], localWins);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(local) && Array.isArray(remote)) {
    const m = mergeList(Array.isArray(base) ? base : [], local, remote, localWins);
    if (m) return m;
  }
  return localWins ? local : remote;
}

/** Senza «base» non si sa cosa è stato tolto e cosa aggiunto: si tiene tutto, e dove i valori non coincidono vale il server. */
export function mergeStates(base: HubState | null, local: HubState, remote: HubState): HubState {
  const localWins = base !== null && (local.updatedAt ?? 0) > (remote.updatedAt ?? 0);
  const out = merge3(base, local, remote, localWins) as HubState;
  return { ...out, updatedAt: Math.max(local.updatedAt ?? 0, remote.updatedAt ?? 0) };
}
