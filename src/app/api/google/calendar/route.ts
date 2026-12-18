import { requireSignedIn } from "@/lib/server/auth";
import { gapi, getLink } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";
import type { IcsEvent } from "@/lib/ics";

const C = "https://www.googleapis.com/calendar/v3";

interface GEvent {
  id: string;
  summary?: string;
  location?: string;
  description?: string;
  start: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  status?: string;
  colorId?: string;
  extendedProperties?: { private?: { key?: string } };
}

/** Eventi dei calendari Google visibili dell'utente (escluso il calendario dell'hub, che arriva già dall'hub). */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const sp = new URL(req.url).searchParams;
    const timeMin = new Date(sp.get("from") ?? Date.now() - 7 * 86400000).toISOString();
    const timeMax = new Date(sp.get("to") ?? Date.now() + 60 * 86400000).toISOString();
    const link = await getLink(u);
    const list = await gapi<{ items: { id: string; summary: string; backgroundColor?: string; selected?: boolean; primary?: boolean }[] }>(u, `${C}/users/me/calendarList?minAccessRole=reader`);
    const cals = list.items.filter((c) => (c.selected || c.primary) && c.id !== link?.hub_calendar_id).slice(0, 10);
    // colori dei singoli eventi (quelli scelti su Google per un evento, diversi dal colore del calendario)
    const palette = await gapi<{ event?: Record<string, { background: string }> }>(u, `${C}/colors`).then((p) => p.event ?? {}, () => ({}) as Record<string, { background: string }>);
    const out: (IcsEvent & { calendar: string; color: string | null; googleId: string; hubKey?: string })[] = [];
    // dal calendario dell'hub arrivano solo i colori messi a mano su Google, da riportare sugli eventi dell'hub
    const hubCal = link?.hub_calendar_id && list.items.some((c) => c.id === link.hub_calendar_id) ? link.hub_calendar_id : null;
    if (hubCal) {
      try {
        const r = await gapi<{ items: GEvent[] }>(u, `${C}/calendars/${encodeURIComponent(hubCal)}/events?${new URLSearchParams({ timeMin, timeMax, singleEvents: "true", maxResults: "2500" })}`);
        for (const e of r.items) {
          const key = e.extendedProperties?.private?.key;
          const color = e.colorId ? palette[e.colorId]?.background : undefined;
          if (!key || !color || e.status === "cancelled") continue;
          out.push({ uid: `${hubCal}|${e.id}`, googleId: e.id, title: e.summary ?? "", start: e.start.date ?? e.start.dateTime ?? "", end: null, allDay: !!e.start.date, calendar: "Hub personale", color, hubKey: key });
        }
      } catch {
        // senza colori dell'hub si va avanti lo stesso
      }
    }
    await Promise.all(
      cals.map(async (c) => {
        const r = await gapi<{ items: GEvent[] }>(
          u,
          `${C}/calendars/${encodeURIComponent(c.id)}/events?${new URLSearchParams({ timeMin, timeMax, singleEvents: "true", orderBy: "startTime", maxResults: "250" })}`,
        );
        for (const e of r.items) {
          if (e.status === "cancelled") continue;
          out.push({
            uid: `${c.id}|${e.id}`,
            googleId: e.id,
            title: e.summary ?? "(senza titolo)",
            start: e.start.date ?? e.start.dateTime ?? "",
            end: e.end?.date ?? e.end?.dateTime ?? null,
            allDay: !!e.start.date,
            location: e.location,
            description: e.description?.slice(0, 500),
            calendar: c.primary ? "Google" : c.summary,
            color: (e.colorId ? palette[e.colorId]?.background : undefined) ?? c.backgroundColor ?? null,
          });
        }
      }),
    );
    return Response.json(out.sort((a, b) => a.start.localeCompare(b.start)));
  } catch (e) {
    return fail(e, 502);
  }
}
