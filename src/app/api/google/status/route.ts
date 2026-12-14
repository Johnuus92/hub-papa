import { requireUser } from "@/lib/server/auth";
import { DRIVE_SCOPE, YOUTUBE_SCOPE, getLink, googleConfigured, unlink } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    const u = await requireUser(req);
    if (!u || !googleConfigured()) return Response.json({ configured: false, connected: false, email: null });
    const link = await getLink(u);
    return Response.json({ configured: true, connected: !!link, email: link?.email ?? null, drive: !!link?.scopes?.includes(DRIVE_SCOPE), youtube: !!link?.scopes?.includes(YOUTUBE_SCOPE) });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const u = await requireUser(req);
    if (u) await unlink(u);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
