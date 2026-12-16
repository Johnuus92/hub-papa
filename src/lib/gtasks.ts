import type { HubState, Task } from "./types";

/**
 * Attività dell'hub ↔ Google Tasks (lista «Hub personale").
 * Google Tasks tiene solo la data (non l'ora): ora, luogo e note finiscono nelle note del promemoria.
 * Le abitudini restano solo nell'hub. Le ripetute: in Google c'è la prossima scadenza.
 */
export interface GTaskItem {
  id: string; // id attività dell'hub
  gid?: string; // id in Google Tasks (se già creata)
  title: string;
  notes: string;
  due: string | null; // YYYY-MM-DD
  done: boolean;
}
export interface GTaskForeign {
  gid: string;
  title: string;
  notes: string;
  due: string | null;
  done: boolean;
}
export interface GTaskSyncResult {
  created: Record<string, string>; // id hub → gid
  completedRemote: string[]; // id hub spuntati su Google
  gone: string[]; // id hub cancellati su Google
  foreign: GTaskForeign[]; // creati direttamente su Google nella lista dell'hub
  updated: number;
  removed: number;
  more: boolean;
}

export const syncable = (t: Task) => !t.habit;

export function taskNotes(t: Task): string {
  return [t.time ? `Ore ${t.time}` : "", t.location ?? "", t.note?.trim() ?? "", t.subtasks.length ? t.subtasks.map((s) => `${s.done ? "☑" : "☐"} ${s.title}`).join("\n") : ""]
    .filter(Boolean)
    .join("\n")
    .slice(0, 8000);
}

/** Elenco da mandare a Google: tutte le attività da fare + quelle fatte che Google conosce già (per spuntarle). */
export function buildTaskItems(state: HubState): { items: GTaskItem[]; removed: string[] } {
  const map = state.gtasks ?? {};
  const tasks = state.work?.tasks ?? [];
  const items: GTaskItem[] = [];
  for (const t of tasks) {
    if (!syncable(t)) continue;
    const done = t.status === "fatta";
    const gid = map[t.id];
    if (done && !gid) continue;
    if (gid === "") continue; // cancellata su Google: non la ricreo
    items.push({ id: t.id, ...(gid ? { gid } : {}), title: t.title.slice(0, 1000), notes: taskNotes(t), due: t.due, done });
  }
  const ids = new Set(tasks.map((t) => t.id));
  const removed = Object.entries(map)
    .filter(([id, gid]) => gid && !ids.has(id))
    .map(([, gid]) => gid);
  return { items, removed };
}
