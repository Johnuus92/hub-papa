import { requireSignedIn } from "@/lib/server/auth";
import { gapi } from "@/lib/server/google";
import { fail, param } from "@/lib/server/respond";

interface Part {
  mimeType: string;
  filename?: string;
  body?: { data?: string; size?: number };
  parts?: Part[];
  headers?: { name: string; value: string }[];
}

function find(p: Part, mime: string): string | null {
  if (p.mimeType === mime && p.body?.data && !p.filename) return Buffer.from(p.body.data, "base64url").toString("utf8");
  for (const c of p.parts ?? []) {
    const r = find(c, mime);
    if (r) return r;
  }
  return null;
}

function attachments(p: Part, out: string[] = []) {
  if (p.filename) out.push(p.filename);
  for (const c of p.parts ?? []) attachments(c, out);
  return out;
}

/** Un messaggio completo: HTML (mostrato in un riquadro isolato) o testo. */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const id = param(req, "id", 64);
    if (!/^[\w-]+$/.test(id)) throw new Error("Id non valido");
    const m = await gapi<{ id: string; payload: Part }>(u, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`);
    const h = (n: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === n.toLowerCase())?.value ?? "";
    return Response.json({
      id: m.id,
      from: h("From"),
      to: h("To"),
      subject: h("Subject"),
      date: h("Date"),
      html: find(m.payload, "text/html"),
      text: find(m.payload, "text/plain"),
      attachments: attachments(m.payload),
    });
  } catch (e) {
    return fail(e, 502);
  }
}
