import { requireSignedIn } from "@/lib/server/auth";
import { eventId, gapi, getLink, setHubCalendarId } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";

export const maxDuration = 60;

const C = "https://www.googleapis.com/calendar/v3";

interface Item {
  key: string;
  title: string;
  date: string;
  time: string;
  description: string;
  endTime?: string;
  endDate?: string;
  location?: string;
}

/**
 * Sincronizza le scadenze dell'hub nel calendario Google "Hub personale":
 * crea quelli nuovi, aggiorna quelli cambiati, elimina quelli tolti.
 */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const body = (await req.json()) as { items: Item[] };
    if (!Array.isArray(body.items) || body.items.length > 2000) throw new Error("Elenco non valido");
    // le partite (chiavi «sp:») non vanno mai sul calendario esterno, anche se le manda una scheda o un'app
    // ancora alla versione vecchia: si scartano qui, così quelle già copiate vengono tolte
    const items = body.items.filter((i) => typeof i?.key === "string" && !i.key.startsWith("sp:"));
    const link = await getLink(u);
    if (!link) throw Object.assign(new Error("Account Google non collegato"), { name: "NotLinked" });

    let calId = link.hub_calendar_id;
    if (calId) {
      try {
        await gapi(u, `${C}/calendars/${encodeURIComponent(calId)}`);
      } catch {
        calId = null;
      }
    }
    if (!calId) {
      const cal = await gapi<{ id: string }>(u, `${C}/calendars`, { method: "POST", body: JSON.stringify({ summary: "Hub personale", timeZone: "Europe/Rome", description: "Scadenze, cedole e promemoria dall'hub" }) });
      calId = cal.id;
      await setHubCalendarId(u, calId);
    }
    const base = `${C}/calendars/${encodeURIComponent(calId)}/events`;

    // eventi esistenti nel calendario dell'hub
    const existing = new Map<string, string>(); // id → firma
    let pageToken = "";
    do {
      const r = await gapi<{ items: { id: string; extendedProperties?: { private?: { sig?: string } } }[]; nextPageToken?: string }>(
        u,
        `${base}?${new URLSearchParams({ maxResults: "2500", showDeleted: "false", ...(pageToken ? { pageToken } : {}) })}`,
      );
      for (const e of r.items) existing.set(e.id, e.extendedProperties?.private?.sig ?? "");
      pageToken = r.nextPageToken ?? "";
    } while (pageToken);

    const wanted = new Map(items.map((i) => [eventId(i.key), i]));
    let created = 0, updated = 0, removed = 0;
    const tasks: (() => Promise<void>)[] = [];

    for (const [id, i] of wanted) {
      // "v2": da qui in poi ogni evento porta anche la sua chiave dell'hub, per riportare nell'hub il colore scelto su Google
      const sig = `v2|${i.title}|${i.date}|${i.time}|${i.description}|${i.endDate ?? ""}|${i.endTime ?? ""}|${i.location ?? ""}`;
      if (existing.get(id) === sig) continue;
      const okDate = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= i.date ? d : null);
      const okTime = (t?: string) => (t && /^\d{2}:\d{2}$/.test(t) ? t : null);
      const lastDay = okDate(i.endDate) ?? i.date;
      const when = i.time
        ? (() => {
            const s = `${i.date}T${i.time}:00`;
            const endT = okTime(i.endTime);
            if (endT && `${lastDay}T${endT}` > `${i.date}T${i.time}`) return { start: { dateTime: s, timeZone: "Europe/Rome" }, end: { dateTime: `${lastDay}T${endT}:00`, timeZone: "Europe/Rome" } };
            const e = new Date(`${i.date}T${i.time}:00Z`);
            e.setUTCMinutes(e.getUTCMinutes() + 30);
            return { start: { dateTime: s, timeZone: "Europe/Rome" }, end: { dateTime: e.toISOString().slice(0, 19), timeZone: "Europe/Rome" } };
          })()
        : (() => {
            const n = new Date(lastDay + "T12:00:00Z");
            n.setUTCDate(n.getUTCDate() + 1);
            return { start: { date: i.date }, end: { date: n.toISOString().slice(0, 10) } };
          })();
      const body = JSON.stringify({ id, summary: i.title, description: i.description, location: i.location?.slice(0, 500), ...when, extendedProperties: { private: { sig, key: i.key.slice(0, 200) } }, reminders: { useDefault: true } });
      if (existing.has(id)) {
        // PATCH e non PUT: il colore scelto su Google per l'evento resta com'è
        tasks.push(async () => { await gapi(u, `${base}/${id}`, { method: "PATCH", body }); updated++; });
      } else {
        tasks.push(async () => {
          try {
            await gapi(u, base, { method: "POST", body });
          } catch (e) {
            if ((e as { status?: number }).status === 409) await gapi(u, `${base}/${id}`, { method: "PATCH", body });
            else throw e;
          }
          created++;
        });
      }
    }
    for (const id of existing.keys()) {
      if (!wanted.has(id))
        tasks.push(async () => {
          try {
            await gapi(u, `${base}/${id}`, { method: "DELETE" });
          } catch (e) {
            const st = (e as { status?: number }).status;
            if (st !== 404 && st !== 410) throw e; // già tolto
          }
          removed++;
        });
    }

    // vecchi calendari «Hub personale» rimasti indietro (per esempio dopo aver ricollegato Google):
    // le copie fatte dall'hub (partite comprese) si tolgono, gli eventi aggiunti a mano restano
    try {
      const cl = await gapi<{ items: { id: string; summary?: string; accessRole?: string }[] }>(u, `${C}/users/me/calendarList?minAccessRole=owner`);
      for (const c of cl.items) {
        if (c.id === calId || c.summary !== "Hub personale") continue;
        const ob = `${C}/calendars/${encodeURIComponent(c.id)}/events`;
        let pt = "";
        do {
          const r = await gapi<{ items: { id: string; extendedProperties?: { private?: { sig?: string } } }[]; nextPageToken?: string }>(
            u,
            `${ob}?${new URLSearchParams({ maxResults: "2500", ...(pt ? { pageToken: pt } : {}) })}`,
          );
          for (const e of r.items)
            if (e.id.startsWith("hub") && e.extendedProperties?.private?.sig != null)
              tasks.push(async () => {
                try {
                  await gapi(u, `${ob}/${e.id}`, { method: "DELETE" });
                } catch (err) {
                  const st = (err as { status?: number }).status;
                  if (st !== 404 && st !== 410) throw err;
                }
                removed++;
              });
          pt = r.nextPageToken ?? "";
        } while (pt);
      }
    } catch {
      // l'elenco dei calendari non è indispensabile: la sincronizzazione va avanti lo stesso
    }

    // poche richieste alla volta per rispettare i limiti di Google
    // a gruppi, entro un tempo massimo: se resta lavoro (o qualcosa fallisce) il browser richiama la sincronizzazione
    const t0 = Date.now();
    let failed = 0;
    let done = 0;
    for (let i = 0; i < tasks.length && Date.now() - t0 < 40000; i += 5) {
      const r = await Promise.allSettled(tasks.slice(i, i + 5).map((t) => t()));
      failed += r.filter((x) => x.status === "rejected").length;
      done = i + 5;
    }
    const more = failed > 0 || done < tasks.length;
    return Response.json({ created, updated, removed, more, calendarId: calId });
  } catch (e) {
    return fail(e, 502);
  }
}
