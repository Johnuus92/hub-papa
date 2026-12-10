import { requireSignedIn } from "@/lib/server/auth";
import { calendarObjects, listCalendars, requireICloud } from "@/lib/server/caldav";
import { fail } from "@/lib/server/respond";
import { parseIcs, type IcsEvent } from "@/lib/ics";

/** Eventi dei calendari iCloud scelti (escluso «Hub personale», che arriva già dall'hub). */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const sp = new URL(req.url).searchParams;
    const from = new Date(sp.get("from") ?? Date.now() - 7 * 86400000);
    const to = new Date(sp.get("to") ?? Date.now() + 60 * 86400000);
    if (!(to > from) || to.getTime() - from.getTime() > 400 * 86400000) throw new Error("Intervallo non valido");
    const { link, creds } = await requireICloud(u);
    const cals = (await listCalendars(creds, link.home_url)).filter((c) => c.url !== link.hub_calendar_url && link.read_calendars.includes(c.url)).slice(0, 15);
    const out: (IcsEvent & { calendar: string; color: string | null })[] = [];
    await Promise.all(
      cals.map(async (c) => {
        for (const o of await calendarObjects(creds, c.url, { from, to })) {
          for (const e of parseIcs(o.data, from, to)) out.push({ ...e, uid: `icloud|${e.uid}`, calendar: c.name, color: c.color });
        }
      }),
    );
    return Response.json(out.sort((a, b) => a.start.localeCompare(b.start)));
  } catch (e) {
    return fail(e, 502);
  }
}
