import { requireSignedIn } from "@/lib/server/auth";
import { gapi } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";

/** Crea un evento nel calendario Google principale. */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const b = (await req.json()) as { title?: string; date?: string; time?: string; minutes?: number; description?: string };
    if (!b.title || !b.date || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) throw new Error("Titolo e data obbligatori");
    let start: object, end: object;
    if (b.time && /^\d{2}:\d{2}$/.test(b.time)) {
      const s = new Date(`${b.date}T${b.time}:00`);
      const e = new Date(s.getTime() + (b.minutes ?? 60) * 60000);
      const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:00`;
      start = { dateTime: fmt(s), timeZone: "Europe/Rome" };
      end = { dateTime: fmt(e), timeZone: "Europe/Rome" };
    } else {
      const next = new Date(b.date + "T12:00:00Z");
      next.setUTCDate(next.getUTCDate() + 1);
      start = { date: b.date };
      end = { date: next.toISOString().slice(0, 10) };
    }
    const ev = await gapi<{ id: string; htmlLink: string }>(u, "https://www.googleapis.com/calendar/v3/calendars/primary/events", {
      method: "POST",
      body: JSON.stringify({ summary: b.title.slice(0, 300), description: b.description?.slice(0, 2000), start, end }),
    });
    return Response.json(ev);
  } catch (e) {
    return fail(e, 502);
  }
}

/** Elimina un evento di Google Calendar (uid = "idCalendario|idEvento", come restituito dall'elenco). */
export async function DELETE(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const { uid } = (await req.json()) as { uid?: string };
    const [cal, ev] = (uid ?? "").split("|");
    if (!cal || !ev) throw new Error("Evento non valido");
    await gapi(u, `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(ev)}`, { method: "DELETE" });
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e, 502);
  }
}
