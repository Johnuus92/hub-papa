import { requireSignedIn } from "@/lib/server/auth";
import { gapi } from "@/lib/server/google";
import { fail, param } from "@/lib/server/respond";

interface Part {
  partId?: string;
  mimeType: string;
  filename?: string;
  body?: { data?: string; size?: number; attachmentId?: string };
  parts?: Part[];
}

const find = (p: Part, id: string): Part | null => (p.partId === id ? p : (p.parts ?? []).reduce<Part | null>((f, c) => f ?? find(c, id), null));

/** Limite delle risposte delle funzioni su Vercel (4,5 MB): oltre si apre l'allegato in Gmail. */
const MAX_ATTACHMENT = 4_200_000;

/**
 * Un allegato di un messaggio Gmail, per parte (gli id degli allegati di Gmail cambiano a ogni lettura).
 * Risponde con il file stesso: il browser lo apre (PDF, immagini) o lo scarica.
 */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const id = param(req, "id", 64);
    const part = param(req, "part", 40);
    if (!/^[\w-]+$/.test(id) || !/^[\d.]+$/.test(part)) throw new Error("Richiesta non valida");
    const base = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}`;
    const m = await gapi<{ payload: Part }>(u, `${base}?format=full`);
    const p = find(m.payload, part);
    if (!p?.filename) throw new Error("Allegato non trovato");
    if ((p.body?.size ?? 0) > MAX_ATTACHMENT) throw new Error("Allegato troppo grande per l'hub: aprilo in Gmail");
    const data = p.body?.data ?? (p.body?.attachmentId ? (await gapi<{ data?: string }>(u, `${base}/attachments/${p.body.attachmentId}`)).data : undefined);
    if (!data) throw new Error("Allegato vuoto");
    const buf = Buffer.from(data, "base64url");
    const name = p.filename.replace(/[\r\n"]/g, "_");
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": p.mimeType || "application/octet-stream",
        "Content-Length": String(buf.length),
        "Content-Disposition": `inline; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return fail(e, 502);
  }
}
