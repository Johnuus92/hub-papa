import { requireSignedIn } from "@/lib/server/auth";
import { gapi } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";
import { buildShipments, extractLinks, htmlToText, type ShipEmail } from "@/lib/shipments";

const G = "https://gmail.googleapis.com/gmail/v1/users/me";

interface Part {
  mimeType: string;
  body?: { data?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
}

const QUERY =
  'newer_than:40d -category:promotions -category:social -category:forums (spedito OR spedita OR spedizione OR "in consegna" OR consegnato OR consegnata OR tracciamento OR tracking OR "lettera di vettura" OR "pronto per il ritiro" OR shipped OR delivered OR "out for delivery" OR pacco)';

/** Un'email non cambia: una volta letta la si tiene in memoria e non si richiede più a Gmail. */
const seen = new Map<string, ShipEmail>();
/** Ultimo risultato per utente: più schede o dispositivi aperti insieme non rifanno la ricerca. */
const recent = new Map<string, { at: number; body: unknown }>();
const FRESH = 5 * 60_000;

function walk(p: Part, out: Part[] = []) {
  out.push(p);
  for (const c of p.parts ?? []) walk(c, out);
  return out;
}

/** Spedizioni trovate nelle email degli ultimi 40 giorni (sola lettura, nessun servizio esterno). */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const hit = recent.get(u.id);
    if (hit && Date.now() - hit.at < FRESH) return Response.json(hit.body);
    const list = await gapi<{ messages?: { id: string }[] }>(u, `${G}/messages?${new URLSearchParams({ q: QUERY, maxResults: "40" })}`);
    const ids = (list.messages ?? []).map((m) => m.id);
    const emails: ShipEmail[] = ids.map((id) => seen.get(`${u.id}:${id}`)).filter((e): e is ShipEmail => !!e);
    const missing = ids.filter((id) => !seen.has(`${u.id}:${id}`));
    // le chiamate passano dal limite per utente di gapi (poche alla volta)
    const fetched = await Promise.all(
      missing.map((id) => gapi<{ id: string; internalDate: string; payload: Part }>(u, `${G}/messages/${id}?format=full`).catch((e: Error) => (e.name === "GoogleBusy" ? e : null))),
    );
    const busy = fetched.find((m): m is Error => m instanceof Error);
    for (const m of fetched) {
      if (!m || m instanceof Error) continue;
      const parts = walk(m.payload);
      const h = (n: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === n.toLowerCase())?.value ?? "";
      const dec = (p?: Part) => (p?.body?.data ? Buffer.from(p.body.data, "base64url").toString("utf8") : "");
      const html = dec(parts.find((p) => p.mimeType === "text/html"));
      const plain = dec(parts.find((p) => p.mimeType === "text/plain"));
      const e: ShipEmail = {
        id: m.id,
        date: new Date(Number(m.internalDate)).toISOString(),
        from: h("From"),
        subject: h("Subject"),
        text: (plain || htmlToText(html)).slice(0, 20000),
        links: html ? extractLinks(html) : [...plain.matchAll(/https?:\/\/[^\s<>"]+/g)].map((x) => x[0]).slice(0, 100),
      };
      if (seen.size > 2000) seen.delete(seen.keys().next().value!);
      seen.set(`${u.id}:${m.id}`, e);
      emails.push(e);
    }
    // se Gmail ci ha fermato a metà, meglio dirlo che mostrare un elenco incompleto
    if (busy) throw busy;
    const body = { shipments: buildShipments(emails), checked: emails.length };
    if (recent.size > 200) recent.clear();
    recent.set(u.id, { at: Date.now(), body });
    return Response.json(body);
  } catch (e) {
    return fail(e, 502);
  }
}
