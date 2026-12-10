import { requireSignedIn, userClient } from "@/lib/server/auth";
import { encrypt } from "@/lib/server/crypto";
import { discoverHome, ensureHubCalendar, getICloudLink, credsOf, listCalendars } from "@/lib/server/caldav";
import { fail } from "@/lib/server/respond";

/** Stato del collegamento iCloud e calendari disponibili. */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const link = await getICloudLink(u);
    if (!link) return Response.json({ connected: false });
    let calendars: { url: string; name: string; color: string | null; read: boolean; hub: boolean }[] = [];
    let error = "";
    try {
      calendars = (await listCalendars(credsOf(link), link.home_url)).map((c) => ({ ...c, read: link.read_calendars.includes(c.url), hub: c.url === link.hub_calendar_url }));
    } catch (e) {
      error = (e as Error).message;
    }
    return Response.json({ connected: true, appleId: link.apple_id, calendars, error });
  } catch (e) {
    return fail(e, 502);
  }
}

/** Collega: verifica le credenziali, trova i calendari e prepara «Hub personale». */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const { appleId, password } = (await req.json()) as { appleId?: string; password?: string };
    const id = String(appleId ?? "").trim().slice(0, 200);
    const pw = String(password ?? "").replace(/\s/g, "").slice(0, 100);
    if (!id || !pw) throw new Error("Inserisci Apple ID e password per le app");
    const creds = { appleId: id, password: pw };
    const home = await discoverHome(creds);
    const hub = await ensureHubCalendar(creds, home);
    const cals = await listCalendars(creds, home);
    const read = cals.filter((c) => c.url !== hub).map((c) => c.url);
    const { error } = await userClient(u)
      .from("icloud_links")
      .upsert({ user_id: u.id, apple_id: id, password_enc: encrypt(pw), home_url: home, hub_calendar_url: hub, read_calendars: read, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return Response.json({ connected: true, appleId: id, calendars: cals.length });
  } catch (e) {
    return fail(e, 400);
  }
}

/** Sceglie quali calendari iCloud mostrare nell'hub. */
export async function PATCH(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const { read } = (await req.json()) as { read?: unknown };
    const list = Array.isArray(read) ? read.filter((x): x is string => typeof x === "string" && /^https:\/\//.test(x)).slice(0, 30) : [];
    const { error } = await userClient(u).from("icloud_links").update({ read_calendars: list, updated_at: new Date().toISOString() }).eq("user_id", u.id);
    if (error) throw new Error(error.message);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e, 400);
  }
}

/** Scollega (il calendario «Hub personale» su iCloud resta: si può cancellare da iPhone). */
export async function DELETE(req: Request) {
  try {
    const u = await requireSignedIn(req);
    await userClient(u).from("icloud_links").delete().eq("user_id", u.id);
    return Response.json({ connected: false });
  } catch (e) {
    return fail(e, 400);
  }
}
