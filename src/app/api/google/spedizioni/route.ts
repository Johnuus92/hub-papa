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

function walk(p: Part, out: Part[] = []) {
  out.push(p);
  for (const c of p.parts ?? []) walk(c, out);
  return out;
}

/** Spedizioni trovate nelle email degli ultimi 40 giorni (sola lettura, nessun servizio esterno). */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const list = await gapi<{ messages?: { id: string }[] }>(u, `${G}/messages?${new URLSearchParams({ q: QUERY, maxResults: "40" })}`);
    const emails: ShipEmail[] = [];
    // a gruppi di 8, per non superare i limiti di Gmail
    const ids = (list.messages ?? []).map((m) => m.id);
    for (let i = 0; i < ids.length; i += 8) {
      const batch = await Promise.all(
        ids.slice(i, i + 8).map((id) =>
          gapi<{ id: string; internalDate: string; payload: Part }>(u, `${G}/messages/${id}?format=full`).catch(() => null),
        ),
      );
      for (const m of batch) {
        if (!m) continue;
        const parts = walk(m.payload);
        const h = (n: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === n.toLowerCase())?.value ?? "";
        const dec = (p?: Part) => (p?.body?.data ? Buffer.from(p.body.data, "base64url").toString("utf8") : "");
        const html = dec(parts.find((p) => p.mimeType === "text/html"));
        const plain = dec(parts.find((p) => p.mimeType === "text/plain"));
        emails.push({
          id: m.id,
          date: new Date(Number(m.internalDate)).toISOString(),
          from: h("From"),
          subject: h("Subject"),
          text: (plain || htmlToText(html)).slice(0, 20000),
          links: html ? extractLinks(html) : [...plain.matchAll(/https?:\/\/[^\s<>"]+/g)].map((x) => x[0]).slice(0, 100),
        });
      }
    }
    return Response.json({ shipments: buildShipments(emails), checked: emails.length });
  } catch (e) {
    return fail(e, 502);
  }
}
