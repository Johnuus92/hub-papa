/**
 * Confronto tra la lista dell'hub e quella di Bring (logica pura, senza rete).
 * Per ogni articolo l'hub ricorda l'ultimo stato visto su Bring (bring_state): così si capisce
 * chi ha cambiato cosa. Se cambiano tutti e due, vince Bring.
 */
export interface HubRow {
  id: string;
  text: string;
  qty: string;
  done: boolean;
  bring_uuid: string | null;
  bring_state: "purchase" | "recently" | null;
}
export interface RemoteItem {
  uuid?: string;
  itemId: string;
  specification?: string;
}
export type Op = "TO_PURCHASE" | "TO_RECENTLY" | "REMOVE";

export const keyOf = (b: RemoteItem) => b.uuid || `id:${b.itemId}`;
export const uuidOf = (key: string) => (key.startsWith("id:") ? "" : key);

export function planSync(hub: HubRow[], remote: { purchase: RemoteItem[]; recently: RemoteItem[] }, t: { toHub: (x: string) => string; toBring: (x: string) => string }) {
  const changes: { itemId: string; spec: string; uuid: string; operation: Op }[] = [];
  const purchase = new Map(remote.purchase.map((b) => [keyOf(b), b]));
  const recently = new Map(remote.recently.map((b) => [keyOf(b), b]));
  const linked = new Set(hub.map((h) => h.bring_uuid).filter(Boolean) as string[]);
  const updates: { id: string; patch: Partial<HubRow> }[] = [];
  const deletes: string[] = [];

  for (const h of hub) {
    if (h.bring_uuid) {
      const b = purchase.get(h.bring_uuid) ?? recently.get(h.bring_uuid);
      const there = purchase.has(h.bring_uuid) ? "purchase" : recently.has(h.bring_uuid) ? "recently" : null;
      const here = h.done ? "recently" : "purchase";
      if (!there) {
        deletes.push(h.id); // tolto su Bring
      } else if (there !== h.bring_state) {
        // cambiato su Bring (dall'app o da Alexa)
        updates.push({ id: h.id, patch: { done: there === "recently", bring_state: there, ...(b?.specification !== undefined && b.specification !== h.qty ? { qty: b.specification } : {}) } });
      } else if (here !== h.bring_state) {
        // cambiato nell'hub
        changes.push({ itemId: b!.itemId, spec: h.qty, uuid: uuidOf(h.bring_uuid), operation: here === "recently" ? "TO_RECENTLY" : "TO_PURCHASE" });
        updates.push({ id: h.id, patch: { bring_state: here } });
      } else if (there === "purchase" && (b?.specification ?? "") !== h.qty) {
        updates.push({ id: h.id, patch: { qty: b?.specification ?? "" } });
      }
      continue;
    }
    if (h.done) continue; // già nel carrello prima del collegamento: resta solo nell'hub
    // articolo nuovo nell'hub: se su Bring c'è già con lo stesso nome lo si abbina, altrimenti lo si aggiunge
    const name = t.toBring(h.text);
    const same = [...purchase.entries()].find(([k, b]) => !linked.has(k) && b.itemId.toLowerCase() === name.toLowerCase());
    if (same) {
      linked.add(same[0]);
      updates.push({ id: h.id, patch: { bring_uuid: same[0], bring_state: "purchase" } });
    } else {
      const uuid = crypto.randomUUID();
      changes.push({ itemId: name, spec: h.qty, uuid, operation: "TO_PURCHASE" });
      linked.add(uuid);
      updates.push({ id: h.id, patch: { bring_uuid: uuid, bring_state: "purchase" } });
    }
  }

  // articoli aggiunti su Bring e non ancora nell'hub
  const inserts = [...purchase.entries()]
    .filter(([k]) => !linked.has(k))
    .map(([k, b]) => {
      const text = t.toHub(b.itemId).slice(0, 200);
      return { text, qty: b.specification ?? "", bring_uuid: k, bring_state: "purchase" as const };
    });


  return { changes, updates, deletes, inserts };
}
