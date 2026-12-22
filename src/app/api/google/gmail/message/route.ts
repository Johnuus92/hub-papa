import { requireSignedIn } from "@/lib/server/auth";
import { gapi } from "@/lib/server/google";
import { fail, param } from "@/lib/server/respond";

interface Part {
  partId?: string;
  mimeType: string;
  filename?: string;
  body?: { data?: string; size?: number; attachmentId?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
}

const header = (p: Part, n: string) => p.headers?.find((x) => x.name.toLowerCase() === n.toLowerCase())?.value ?? "";

function walk(p: Part, out: Part[] = []) {
  out.push(p);
  for (const c of p.parts ?? []) walk(c, out);
  return out;
}

/** Decodifica il testo rispettando il charset della parte (molte email non sono in UTF-8). */
function decode(buf: Buffer, p: Part) {
  const cs = /charset="?([\w-]+)/i.exec(header(p, "Content-Type"))?.[1] ?? "utf-8";
  try {
    return new TextDecoder(cs.toLowerCase()).decode(buf);
  } catch {
    return buf.toString("utf8");
  }
}

const MAX_INLINE = 4 * 1024 * 1024;

/** Un messaggio completo: HTML con le immagini incorporate (mostrato in un riquadro isolato) o testo. */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const id = param(req, "id", 64);
    if (!/^[\w-]+$/.test(id)) throw new Error("Id non valido");
    const base = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}`;
    const m = await gapi<{ id: string; payload: Part }>(u, `${base}?format=full`);
    const parts = walk(m.payload);

    // Corpo della parte: se è grande, Gmail lo manda come allegato separato
    const body = async (p: Part): Promise<Buffer | null> => {
      if (p.body?.data) return Buffer.from(p.body.data, "base64url");
      if (p.body?.attachmentId) {
        const a = await gapi<{ data?: string }>(u, `${base}/attachments/${p.body.attachmentId}`);
        return a.data ? Buffer.from(a.data, "base64url") : null;
      }
      return null;
    };
    const isAttachment = (p: Part) => /attachment/i.test(header(p, "Content-Disposition"));
    const textPart = async (mime: string) => {
      const p = parts.find((x) => x.mimeType === mime && !isAttachment(x) && (x.body?.data || x.body?.attachmentId));
      const b = p ? await body(p) : null;
      return p && b ? decode(b, p) : null;
    };

    let html = await textPart("text/html");
    const text = await textPart("text/plain");

    // Immagini interne (cid:): le incorporo, così il modello dell'email resta com'è
    if (html && /cid:/i.test(html)) {
      let total = 0;
      for (const p of parts) {
        const cid = header(p, "Content-ID").replace(/[<>]/g, "").trim();
        if (!cid || !p.mimeType.startsWith("image/") || !html.includes(cid)) continue;
        if ((p.body?.size ?? 0) + total > MAX_INLINE) continue;
        const b = await body(p).catch(() => null);
        if (!b) continue;
        total += b.length;
        const uri = `data:${p.mimeType};base64,${b.toString("base64")}`;
        html = html.split(`cid:${cid}`).join(uri);
      }
    }

    const h = (n: string) => header(m.payload, n);
    return Response.json({
      id: m.id,
      from: h("From"),
      to: h("To"),
      subject: h("Subject"),
      date: h("Date"),
      html,
      text,
      attachments: parts
        .filter((p) => p.filename && p.partId && (isAttachment(p) || !header(p, "Content-ID")))
        .map((p) => ({ name: p.filename!, mime: p.mimeType, size: p.body?.size ?? 0, part: p.partId! })),
    });
  } catch (e) {
    return fail(e, 502);
  }
}
