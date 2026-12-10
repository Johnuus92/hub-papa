import { requireSignedIn } from "@/lib/server/auth";
import { gapi } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";

/**
 * Copia dei dati dell'hub nella cartella «Hub personale» di Google Drive.
 * Con il permesso drive.file l'hub vede e modifica solo i file che ha creato lui.
 */
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER = "Hub personale";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const MAX = 8 * 1024 * 1024;

interface DFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}
type U = Awaited<ReturnType<typeof requireSignedIn>>;
const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

async function find(u: U, query: string) {
  const r = await gapi<{ files: DFile[] }>(u, `${API}?${new URLSearchParams({ q: `${query} and trashed=false`, fields: "files(id,name,modifiedTime,webViewLink)", pageSize: "50", spaces: "drive" })}`);
  return r.files ?? [];
}

async function folder(u: U, create: boolean): Promise<DFile | null> {
  const [f] = await find(u, `name='${q(FOLDER)}' and mimeType='${FOLDER_MIME}'`);
  if (f || !create) return f ?? null;
  return gapi<DFile>(u, `${API}?fields=id,name,webViewLink`, { method: "POST", body: JSON.stringify({ name: FOLDER, mimeType: FOLDER_MIME }) });
}

/** Stato della copia: cartella, file e data dell'ultimo aggiornamento. GET ?backup=1 restituisce il backup completo (per il ripristino). */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const f = await folder(u, false);
    if (!f) return Response.json({ folder: null, files: [] });
    const files = await find(u, `'${f.id}' in parents`);
    if (new URL(req.url).searchParams.get("backup")) {
      const b = files.find((x) => x.name === "hub-backup.json");
      if (!b) throw new Error("Su Drive non c'è ancora un backup dell'hub");
      const backup = await gapi<unknown>(u, `${API}/${b.id}?alt=media`);
      return Response.json({ backup, modifiedTime: b.modifiedTime });
    }
    return Response.json({ folder: { id: f.id, url: f.webViewLink }, files: files.map((x) => ({ name: x.name, modifiedTime: x.modifiedTime })) });
  } catch (e) {
    return fail(e, 502);
  }
}

/** Crea o aggiorna i file indicati nella cartella dell'hub. */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const { files } = (await req.json()) as { files?: { name: string; mime: string; content: string }[] };
    if (!Array.isArray(files) || !files.length || files.length > 10) throw new Error("Nessun file da salvare");
    for (const f of files) {
      if (typeof f.name !== "string" || !/^[\p{L}\p{N} ._-]{1,80}$/u.test(f.name)) throw new Error("Nome file non valido");
      if (typeof f.content !== "string" || f.content.length > MAX) throw new Error("File troppo grande");
      if (!/^(text\/markdown|text\/plain|application\/json)$/.test(f.mime)) throw new Error("Tipo di file non ammesso");
    }
    const dir = (await folder(u, true))!;
    const existing = new Map((await find(u, `'${dir.id}' in parents`)).map((x) => [x.name, x.id]));
    for (const f of files) {
      const id = existing.get(f.name);
      const type = `${f.mime}; charset=UTF-8`;
      if (id) {
        await gapi(u, `${UPLOAD}/${id}?uploadType=media&fields=id`, { method: "PATCH", body: f.content, headers: { "Content-Type": type } });
      } else {
        const boundary = `hub${crypto.randomUUID().replace(/-/g, "")}`;
        const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: f.name, parents: [dir.id], mimeType: f.mime })}\r\n--${boundary}\r\nContent-Type: ${type}\r\n\r\n${f.content}\r\n--${boundary}--`;
        await gapi(u, `${UPLOAD}?uploadType=multipart&fields=id`, { method: "POST", body, headers: { "Content-Type": `multipart/related; boundary=${boundary}` } });
      }
    }
    return Response.json({ ok: true, folder: dir.webViewLink ?? null, at: new Date().toISOString() });
  } catch (e) {
    return fail(e, 502);
  }
}
