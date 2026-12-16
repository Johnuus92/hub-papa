import { requireSignedIn } from "@/lib/server/auth";
import { gapi, getLink, TASKS_SCOPE } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";
import type { GTaskForeign, GTaskItem, GTaskSyncResult } from "@/lib/gtasks";

export const maxDuration = 60;

const T = "https://tasks.googleapis.com/tasks/v1";
const LIST = "Hub personale";

interface GTask {
  id: string;
  title?: string;
  notes?: string;
  due?: string;
  status?: "needsAction" | "completed";
  deleted?: boolean;
}

const dueOf = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00:00.000Z` : undefined);

/**
 * Allinea le attività dell'hub con la lista «Hub personale» di Google Tasks, nei due sensi:
 * l'hub crea/aggiorna/cancella; da Google arrivano spunte, riaperture, cancellazioni e attività nuove.
 */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const { items, removed } = (await req.json()) as { items: GTaskItem[]; removed: string[] };
    if (!Array.isArray(items) || items.length > 3000 || !Array.isArray(removed)) throw new Error("Elenco non valido");
    const link = await getLink(u);
    if (!link) throw Object.assign(new Error("Account Google non collegato"), { name: "NotLinked" });
    if (!link.scopes?.split(" ").includes(TASKS_SCOPE)) throw Object.assign(new Error("Ricollega Google per dare il permesso alle attività"), { name: "NotLinked" });

    // la lista dell'hub (creata la prima volta)
    const lists = await gapi<{ items?: { id: string; title: string }[] }>(u, `${T}/users/@me/lists?maxResults=100`);
    let listId = lists.items?.find((l) => l.title === LIST)?.id;
    if (!listId) listId = (await gapi<{ id: string }>(u, `${T}/users/@me/lists`, { method: "POST", body: JSON.stringify({ title: LIST }) })).id;
    const base = `${T}/lists/${encodeURIComponent(listId)}/tasks`;

    const existing = new Map<string, GTask>();
    let pageToken = "";
    do {
      const r = await gapi<{ items?: GTask[]; nextPageToken?: string }>(
        u,
        `${base}?${new URLSearchParams({ maxResults: "100", showCompleted: "true", showHidden: "true", ...(pageToken ? { pageToken } : {}) })}`,
      );
      for (const t of r.items ?? []) if (!t.deleted) existing.set(t.id, t);
      pageToken = r.nextPageToken ?? "";
    } while (pageToken);

    const res: GTaskSyncResult = { created: {}, completedRemote: [], gone: [], foreign: [], updated: 0, removed: 0, more: false };
    const jobs: (() => Promise<void>)[] = [];
    const known = new Set<string>(removed);

    for (const it of items) {
      const body = { title: it.title, notes: it.notes, due: dueOf(it.due), status: it.done ? "completed" : "needsAction" };
      if (it.gid) {
        known.add(it.gid);
        const g = existing.get(it.gid);
        if (!g) {
          res.gone.push(it.id);
          continue;
        }
        const gDone = g.status === "completed";
        // cambiato sul telefono: vince Google per la spunta
        if (gDone && !it.done) {
          res.completedRemote.push(it.id);
          continue;
        }
        const same = (g.title ?? "") === it.title && (g.notes ?? "") === it.notes && (g.due?.slice(0, 10) ?? null) === (it.due ?? null) && gDone === it.done;
        if (same) continue;
        jobs.push(async () => {
          await gapi(u, `${base}/${it.gid}`, { method: "PATCH", body: JSON.stringify({ ...body, due: body.due ?? null }) });
          res.updated++;
        });
      } else {
        jobs.push(async () => {
          const g = await gapi<{ id: string }>(u, base, { method: "POST", body: JSON.stringify(body) });
          res.created[it.id] = g.id;
        });
      }
    }
    for (const gid of removed)
      if (existing.has(gid))
        jobs.push(async () => {
          try {
            await gapi(u, `${base}/${gid}`, { method: "DELETE" });
          } catch (e) {
            const st = (e as { status?: number }).status;
            if (st !== 404 && st !== 410) throw e;
          }
          res.removed++;
        });
    // scritte direttamente su Google, nella lista dell'hub: arrivano nell'hub
    for (const g of existing.values())
      if (!known.has(g.id) && g.title?.trim() && g.status !== "completed")
        res.foreign.push({ gid: g.id, title: g.title, notes: g.notes ?? "", due: g.due?.slice(0, 10) ?? null, done: false } satisfies GTaskForeign);

    const t0 = Date.now();
    let failed = 0;
    let done = 0;
    for (let i = 0; i < jobs.length && Date.now() - t0 < 40000; i += 5) {
      const r = await Promise.allSettled(jobs.slice(i, i + 5).map((j) => j()));
      failed += r.filter((x) => x.status === "rejected").length;
      done = i + 5;
    }
    res.more = failed > 0 || done < jobs.length;
    return Response.json(res);
  } catch (e) {
    return fail(e, 502);
  }
}
