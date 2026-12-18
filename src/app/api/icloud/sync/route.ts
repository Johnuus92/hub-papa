import { createHash } from "node:crypto";
import { requireSignedIn } from "@/lib/server/auth";
import { calendarObjects, deleteObject, putObject, requireICloud } from "@/lib/server/caldav";
import { eventId } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";
import { buildIcs } from "@/lib/ics";

export const maxDuration = 60;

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

const okDate = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined);
const okTime = (t?: string) => (t && /^\d{2}:\d{2}$/.test(t) ? t : undefined);

/** Allinea il calendario iCloud «Hub personale»: aggiunge, aggiorna e toglie gli eventi dell'hub. */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const body = (await req.json()) as { items: Item[] };
    if (!Array.isArray(body.items) || body.items.length > 2000) throw new Error("Elenco non valido");
    // le partite (chiavi «sp:») non vanno mai sul calendario esterno, anche se le manda una scheda o un'app
    // ancora alla versione vecchia: si scartano qui, così quelle già copiate vengono tolte
    const items = body.items.filter((i) => typeof i?.key === "string" && !i.key.startsWith("sp:"));
    const { link, creds } = await requireICloud(u);
    const cal = link.hub_calendar_url && (link.hub_calendar_url.endsWith("/") ? link.hub_calendar_url : link.hub_calendar_url + "/");
    if (!cal) throw new Error("Calendario «Hub personale» non trovato: scollega e ricollega iCloud");

    const existing = new Map<string, string>(); // url → firma
    for (const o of await calendarObjects(creds, cal)) existing.set(o.href, o.data.match(/X-HUB-SIG:(\w+)/)?.[1] ?? "");

    const wanted = new Map<string, { item: Item; sig: string }>();
    for (const i of items) {
      if (!okDate(i.date)) continue;
      const sig = createHash("sha1").update(JSON.stringify([i.title, i.date, i.time, i.description, i.endDate, i.endTime, i.location])).digest("hex").slice(0, 16);
      wanted.set(new URL(`${eventId(i.key)}.ics`, cal).toString(), { item: i, sig });
    }

    let created = 0, updated = 0, removed = 0;
    const tasks: (() => Promise<void>)[] = [];
    for (const [url, { item: i, sig }] of wanted) {
      if (existing.get(url) === sig) continue;
      const time = okTime(i.time);
      const endTime = okTime(i.endTime);
      const endDate = okDate(i.endDate) && i.endDate! >= i.date ? i.endDate : undefined;
      const ics = buildIcs(
        "Hub personale",
        [{
          uid: `${eventId(i.key)}@hub-personale`,
          title: String(i.title).slice(0, 300),
          start: time ? `${i.date}T${time}` : i.date,
          end: time ? (endTime ? `${endDate ?? i.date}T${endTime}` : null) : endDate ?? null,
          allDay: !time,
          description: String(i.description ?? "").slice(0, 1000),
          location: i.location?.slice(0, 500),
          extra: [`X-HUB-SIG:${sig}`],
        }],
        { caldav: true },
      );
      const isNew = !existing.has(url);
      tasks.push(async () => {
        await putObject(creds, url, ics);
        if (isNew) created++;
        else updated++;
      });
    }
    for (const url of existing.keys()) if (!wanted.has(url)) tasks.push(async () => { await deleteObject(creds, url); removed++; });

    // a gruppi, entro un tempo massimo: se resta lavoro (o qualcosa fallisce) il browser richiama la sincronizzazione
    const t0 = Date.now();
    let failed = 0;
    let done = 0;
    for (let i = 0; i < tasks.length && Date.now() - t0 < 40000; i += 6) {
      const r = await Promise.allSettled(tasks.slice(i, i + 6).map((t) => t()));
      failed += r.filter((x) => x.status === "rejected").length;
      done = i + 6;
    }
    const more = failed > 0 || done < tasks.length;
    return Response.json({ created, updated, removed, more });
  } catch (e) {
    return fail(e, 502);
  }
}
