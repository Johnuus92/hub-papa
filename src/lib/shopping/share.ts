import type { ShopItem } from "@/lib/types";
import { REPARTI } from "./categorie";

/** Articoli da comprare raggruppati per reparto, nell'ordine del supermercato. */
export function byCategory(todo: ShopItem[]) {
  const m = new Map<string, ShopItem[]>();
  for (const it of todo) m.set(it.category, [...(m.get(it.category) ?? []), it]);
  return [...m.entries()].sort((a, b) => REPARTI.indexOf(a[0] as never) - REPARTI.indexOf(b[0] as never));
}

/**
 * Testo della lista per WhatsApp: titolo in grassetto, reparti in grassetto, una riga per articolo
 * con la casella ☐. Niente emoji: WhatsApp per computer le rovina quando arrivano da un link.
 * WhatsApp non ha caselle da spuntare: per spuntare davvero c'è il link alla lista nell'hub.
 */
export function shoppingText(title: string, todo: ShopItem[], link?: string) {
  const n = todo.length;
  const day = new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long" });
  const lines = [`*${title.trim().toUpperCase() || "SPESA"}*`, `${n} ${n === 1 ? "articolo" : "articoli"} · ${day}`];
  for (const [cat, its] of byCategory(todo)) {
    lines.push("", `*${cat}*`);
    for (const i of its) lines.push(`☐ ${i.text.charAt(0).toUpperCase()}${i.text.slice(1)}${i.qty ? ` — ${i.qty}` : ""}`);
  }
  if (link) lines.push("", `Per spuntarli mentre fai la spesa: ${link}`);
  return lines.join("\n");
}
