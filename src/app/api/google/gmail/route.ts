import { requireSignedIn } from "@/lib/server/auth";
import { gapi } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";

const G = "https://gmail.googleapis.com/gmail/v1/users/me";

interface Msg {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet: string;
  internalDate: string;
  payload: { headers: { name: string; value: string }[] };
}

/** Risposte recenti per utente: web e iPhone aperti insieme non rifanno le stesse chiamate a Gmail. */
const recent = new Map<string, { at: number; body: unknown }>();
const FRESH = 45_000;

/** Posta in arrivo: ultimi messaggi (intestazioni e anteprima) e numero di non letti. */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get("q") ?? "").slice(0, 200);
    const pageToken = sp.get("pageToken") ?? "";
    const key = `${u.id}|${q}|${pageToken}`;
    const hit = recent.get(key);
    if (hit && Date.now() - hit.at < FRESH) return Response.json(hit.body);
    const list = await gapi<{ messages?: { id: string }[]; nextPageToken?: string }>(
      u,
      `${G}/messages?${new URLSearchParams({ maxResults: "20", ...(q ? { q } : { labelIds: "INBOX" }), ...(pageToken ? { pageToken } : {}) })}`,
    );
    const msgs = await Promise.all(
      (list.messages ?? []).map((m) =>
        gapi<Msg>(u, `${G}/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`),
      ),
    );
    const inbox = await gapi<{ messagesUnread: number }>(u, `${G}/labels/INBOX`);
    const h = (m: Msg, n: string) => m.payload.headers.find((x) => x.name.toLowerCase() === n.toLowerCase())?.value ?? "";
    const body = {
      unread: inbox.messagesUnread,
      nextPageToken: list.nextPageToken ?? null,
      messages: msgs.map((m) => ({
        id: m.id,
        from: h(m, "From"),
        subject: h(m, "Subject") || "(senza oggetto)",
        date: new Date(Number(m.internalDate)).toISOString(),
        snippet: m.snippet,
        unread: m.labelIds?.includes("UNREAD") ?? false,
      })),
    };
    if (recent.size > 200) recent.clear();
    recent.set(key, { at: Date.now(), body });
    return Response.json(body);
  } catch (e) {
    return fail(e, 502);
  }
}
