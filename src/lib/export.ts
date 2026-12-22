import { agenda, parseIso } from "./agenda";
import type { HubState, ShopItem, ShopList } from "./types";

/**
 * Esportazione leggibile dei dati dell'hub (calendario, attività, note, lista della spesa) in Markdown,
 * più il backup completo in JSON. Serve per Google Drive, iCloud Drive o qualsiasi cartella.
 */
export interface ExportFile {
  name: string;
  mime: string;
  content: string;
}

const d = (s: string) => parseIso(s).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "long", year: "numeric" });

export function buildExport(state: HubState, shop: { lists: ShopList[]; items: ShopItem[] }, now = new Date()): ExportFile[] {
  const stamp = now.toLocaleString("it-IT", { dateStyle: "long", timeStyle: "short" });
  const head = (t: string) => `# ${t}\n\n_Aggiornato dall'hub personale il ${stamp}._\n\n`;

  // calendario: da un mese fa a un anno avanti
  const items = agenda(state, new Date(now.getTime() - 31 * 86400000), new Date(now.getTime() + 365 * 86400000)).filter((i) => !i.key.startsWith("m:") && !(i.discreet && !i.key.startsWith("s:")));
  const byId = new Map(state.notifications.deadlines.map((x) => [x.id, x]));
  let cal = head("Calendario");
  let month = "";
  for (const i of items) {
    const m = parseIso(i.date).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
    if (m !== month) cal += `\n## ${m[0].toUpperCase() + m.slice(1)}\n\n`;
    month = m;
    const ev = byId.get(i.refId);
    const when = `${d(i.date)}${i.time ? ` ${i.time}` : ""}${i.endTime ? `–${i.endTime}` : ""}${i.endDate ? ` → ${d(i.endDate)}` : ""}`;
    cal += `- ${i.done ? "~~" : ""}**${when}** · ${i.title}${i.amount != null ? ` (${i.amount.toLocaleString("it-IT", { style: "currency", currency: "EUR" })})` : ""}${i.done ? "~~" : ""}`;
    if (ev?.location) cal += ` · 📍 ${ev.location}`;
    if (i.note) cal += `\n  ${i.note.replace(/\n/g, "\n  ")}`;
    cal += "\n";
  }

  let tasks = head("Attività");
  const open = state.work.tasks.filter((t) => !t.habit && t.status !== "fatta");
  const done = state.work.tasks.filter((t) => !t.habit && t.status === "fatta").slice(0, 50);
  for (const [title, list] of [["Da fare", open], ["Fatte di recente", done]] as const) {
    tasks += `## ${title}\n\n`;
    if (!list.length) tasks += "_Nessuna._\n";
    for (const t of list) {
      tasks += `- [${t.status === "fatta" ? "x" : " "}] ${t.title}${t.due ? ` · ${d(t.due)}${t.time ? ` ${t.time}` : ""}` : ""}${t.priority >= 2 ? " ❗" : ""}${t.tags.length ? ` · ${t.tags.map((x) => `#${x}`).join(" ")}` : ""}\n`;
      for (const s of t.subtasks) tasks += `  - [${s.done ? "x" : " "}] ${s.title}\n`;
      if (t.note) tasks += `  ${t.note.replace(/\n/g, "\n  ")}\n`;
    }
    tasks += "\n";
  }

  let notes = head("Note");
  for (const n of [...state.work.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)) {
    notes += `## ${n.icon} ${n.title || "Senza titolo"}\n\n`;
    const meta = [n.folder && `Cartella: ${n.folder}`, n.tags.length && `Etichette: ${n.tags.join(", ")}`, n.date && `Giorno: ${d(n.date)}`].filter(Boolean).join(" · ");
    if (meta) notes += `_${meta}_\n\n`;
    notes += `${n.body.trim() || "_(vuota)_"}\n\n---\n\n`;
  }

  let spesa = head("Lista della spesa");
  for (const l of shop.lists) {
    const its = shop.items.filter((i) => i.list_id === l.id);
    spesa += `## ${l.title}\n\n`;
    if (!its.length) spesa += "_Vuota._\n";
    for (const i of its.sort((a, b) => Number(a.done) - Number(b.done) || a.category.localeCompare(b.category))) spesa += `- [${i.done ? "x" : " "}] ${i.text}${i.qty ? ` (${i.qty})` : ""} · ${i.category}\n`;
    spesa += "\n";
  }

  let pagine = head("Le mie pagine");
  if (!state.pages?.list.length) pagine += "_Nessuna pagina._\n";
  for (const p of state.pages?.list ?? []) {
    pagine += `## ${p.icon} ${p.title || "Senza titolo"}\n\n`;
    for (const b of p.blocks) {
      if (b.kind === "titolo") pagine += `### ${b.text}\n\n`;
      else if (b.kind === "testo") pagine += `${b.text}\n\n`;
      else if (b.kind === "link") pagine += `[${b.label || b.url}](${b.url})\n\n`;
      else if (b.kind === "lista") pagine += b.items.map((i) => `- [${i.done ? "x" : " "}] ${i.text}`).join("\n") + "\n\n";
      else if (b.kind === "tabella") {
        const cell = (v: string | number | boolean | null) => (v === true ? "✓" : v === false || v == null ? "" : String(v).replace(/\|/g, "/").replace(/\n/g, " "));
        pagine += `| ${b.columns.map((c) => c.name).join(" | ")} |\n| ${b.columns.map(() => "---").join(" | ")} |\n`;
        for (const r of b.rows) pagine += `| ${b.columns.map((c) => cell(r.cells[c.id] ?? null)).join(" | ")} |\n`;
        pagine += "\n";
      }
    }
    pagine += "---\n\n";
  }

  return [
    { name: "Le mie pagine.md", mime: "text/markdown", content: pagine },
    { name: "Calendario.md", mime: "text/markdown", content: cal },
    { name: "Attività.md", mime: "text/markdown", content: tasks },
    { name: "Note.md", mime: "text/markdown", content: notes },
    { name: "Lista della spesa.md", mime: "text/markdown", content: spesa },
    { name: "hub-backup.json", mime: "application/json", content: JSON.stringify({ ...state, shoppingCloud: shop }, null, 1) },
  ];
}
