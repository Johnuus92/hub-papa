import "server-only";
import { decrypt } from "./crypto";
import { userClient, type AuthUser } from "./auth";

/**
 * Calendario iCloud via CalDAV (gratuito): Apple ID + "password per le app" generata su account.apple.com.
 * Nessuna libreria: poche richieste WebDAV e lettura dell'XML con espressioni regolari tolleranti ai prefissi.
 */
export const ICLOUD_URL = process.env.ICLOUD_CALDAV_URL || "https://caldav.icloud.com";

export interface Creds {
  appleId: string;
  password: string;
}
export interface DavCalendar {
  url: string;
  name: string;
  color: string | null;
}

const xmlUnesc = (s: string) =>
  s
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#13;/g, "\r")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Contenuto del primo elemento con quel nome (qualsiasi prefisso). */
export function tag(xml: string, name: string): string | null {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, "i"));
  return m ? m[1].trim() : null;
}
/** Le singole <response> di una risposta multistatus. */
export function responses(xml: string): string[] {
  return xml.match(/<(?:[\w-]+:)?response(?:\s[^>]*)?>[\s\S]*?<\/(?:[\w-]+:)?response>/gi) ?? [];
}
const hrefOf = (x: string | null) => (x ? xmlUnesc(tag(x, "href") ?? "").trim() : "");

export class DavError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** Richiesta WebDAV con autenticazione; i reindirizzamenti si seguono a mano per non perdere le credenziali. */
export async function dav(c: Creds, method: string, url: string, body?: string, headers: Record<string, string> = {}): Promise<{ status: number; text: string; url: string }> {
  let target = url;
  for (let hop = 0; hop < 4; hop++) {
    const r = await fetch(target, {
      method,
      redirect: "manual",
      headers: {
        Authorization: "Basic " + Buffer.from(`${c.appleId}:${c.password}`).toString("base64"),
        ...(body ? { "Content-Type": method === "PUT" ? "text/calendar; charset=utf-8" : "application/xml; charset=utf-8" } : {}),
        ...headers,
      },
      body,
      signal: AbortSignal.timeout(20000),
    });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      target = new URL(r.headers.get("location")!, target).toString();
      continue;
    }
    const text = await r.text();
    if (r.status === 401) throw new DavError("Apple ID o password per le app non validi. Serve la password per le app (xxxx-xxxx-xxxx-xxxx), non quella dell'Apple ID.", 401);
    if (r.status >= 400 && !(method === "DELETE" && r.status === 404)) throw new DavError(`iCloud ha risposto ${r.status}`, r.status);
    return { status: r.status, text, url: target };
  }
  throw new DavError("Troppi reindirizzamenti da iCloud", 508);
}

const PROPFIND = (props: string) => `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/"><d:prop>${props}</d:prop></d:propfind>`;

/** Trova la cartella dei calendari dell'utente (calendar-home-set). */
export async function discoverHome(c: Creds): Promise<string> {
  const root = await dav(c, "PROPFIND", ICLOUD_URL + "/", PROPFIND("<d:current-user-principal/>"), { Depth: "0" });
  const principal = hrefOf(tag(root.text, "current-user-principal"));
  if (!principal) throw new DavError("iCloud non ha restituito l'account", 502);
  const pUrl = new URL(principal, root.url).toString();
  const p = await dav(c, "PROPFIND", pUrl, PROPFIND("<c:calendar-home-set/>"), { Depth: "0" });
  const home = hrefOf(tag(p.text, "calendar-home-set"));
  if (!home) throw new DavError("iCloud non ha restituito i calendari", 502);
  const url = new URL(home, p.url).toString();
  return url.endsWith("/") ? url : url + "/";
}

/** Calendari con eventi (esclusi i promemoria). */
export async function listCalendars(c: Creds, home: string): Promise<DavCalendar[]> {
  const r = await dav(c, "PROPFIND", home, PROPFIND("<d:resourcetype/><d:displayname/><a:calendar-color/><c:supported-calendar-component-set/>"), { Depth: "1" });
  const out: DavCalendar[] = [];
  for (const x of responses(r.text)) {
    const rt = tag(x, "resourcetype") ?? "";
    if (!/<(?:[\w-]+:)?calendar[\s/>]/i.test(rt)) continue;
    const comps = tag(x, "supported-calendar-component-set");
    if (comps && !/VEVENT/i.test(comps)) continue;
    const color = tag(x, "calendar-color");
    out.push({ url: new URL(hrefOf(x), r.url).toString(), name: xmlUnesc(tag(x, "displayname") ?? "") || "Calendario", color: color ? xmlUnesc(color).slice(0, 7) : null });
  }
  return out;
}

/** Calendario "Hub personale": lo cerca per nome, altrimenti lo crea. */
export async function ensureHubCalendar(c: Creds, home: string): Promise<string> {
  const found = (await listCalendars(c, home)).find((x) => x.name.trim().toLowerCase() === "hub personale");
  if (found) return found.url;
  const url = `${home}hub-personale-${Math.random().toString(36).slice(2, 8)}/`;
  const body = `<?xml version="1.0" encoding="utf-8"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/"><d:set><d:prop><d:displayname>Hub personale</d:displayname><a:calendar-color>#22C55EFF</a:calendar-color><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`;
  try {
    await dav(c, "MKCALENDAR", url, body);
  } catch (e) {
    if (e instanceof DavError && e.status === 401) throw e;
    throw new Error("iCloud non ha permesso di creare il calendario. Crealo tu su iPhone col nome «Hub personale» e ricollega.");
  }
  return url;
}

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Eventi (risorse .ics) di un calendario, eventualmente solo in un intervallo. */
export async function calendarObjects(c: Creds, calUrl: string, range?: { from: Date; to: Date }): Promise<{ href: string; etag: string; data: string }[]> {
  const filter = range
    ? `<c:comp-filter name="VEVENT"><c:time-range start="${utc(range.from)}" end="${utc(range.to)}"/></c:comp-filter>`
    : `<c:comp-filter name="VEVENT"/>`;
  const body = `<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR">${filter}</c:comp-filter></c:filter></c:calendar-query>`;
  const r = await dav(c, "REPORT", calUrl, body, { Depth: "1" });
  return responses(r.text)
    .map((x) => ({ href: new URL(hrefOf(x), r.url).toString(), etag: xmlUnesc(tag(x, "getetag") ?? ""), data: xmlUnesc(tag(x, "calendar-data") ?? "") }))
    .filter((o) => o.data.includes("BEGIN:VCALENDAR"));
}

export async function putObject(c: Creds, url: string, ics: string) {
  await dav(c, "PUT", url, ics);
}
export async function deleteObject(c: Creds, url: string) {
  await dav(c, "DELETE", url);
}
export const davXmlEscape = xmlEsc;

/* ---------- collegamento salvato ---------- */

export interface ICloudLink {
  apple_id: string;
  password_enc: string;
  home_url: string;
  hub_calendar_url: string | null;
  read_calendars: string[];
}

export async function getICloudLink(u: AuthUser): Promise<ICloudLink | null> {
  const { data, error } = await userClient(u).from("icloud_links").select("apple_id, password_enc, home_url, hub_calendar_url, read_calendars").eq("user_id", u.id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ICloudLink | null) ?? null;
}

export function credsOf(link: ICloudLink): Creds {
  return { appleId: link.apple_id, password: decrypt(link.password_enc) };
}

export async function requireICloud(u: AuthUser) {
  const link = await getICloudLink(u);
  if (!link) throw Object.assign(new Error("iCloud non collegato"), { name: "NotLinked" });
  return { link, creds: credsOf(link) };
}
