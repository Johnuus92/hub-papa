import { requireUser } from "@/lib/server/auth";
import { fail, param } from "@/lib/server/respond";
import { fetchText } from "@/lib/server/safe-fetch";
import { parseIcs } from "@/lib/ics";

/** Legge un calendario esterno (indirizzo iCal segreto di Google, link pubblico iCloud…). */
export async function GET(req: Request) {
  try {
    await requireUser(req);
    const raw = param(req, "url", 2000).replace(/^webcals?:\/\//i, "https://");
    const sp = new URL(req.url).searchParams;
    const from = new Date(sp.get("from") ?? Date.now() - 7 * 86400000);
    const to = new Date(sp.get("to") ?? Date.now() + 60 * 86400000);
    const { text } = await fetchText(raw, "text/calendar, */*");
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("L'indirizzo non è un calendario iCal");
    return Response.json(parseIcs(text, from, to));
  } catch (e) {
    return fail(e, 502);
  }
}
