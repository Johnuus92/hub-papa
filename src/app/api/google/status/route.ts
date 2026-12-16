import { requireUser } from "@/lib/server/auth";
import { DRIVE_SCOPE, TASKS_SCOPE, getLink, getYoutubeLink, googleConfigured, unlink, unlinkYoutube } from "@/lib/server/google";
import { fail } from "@/lib/server/respond";

export async function GET(req: Request) {
  try {
    const u = await requireUser(req);
    if (!u || !googleConfigured()) return Response.json({ configured: false, connected: false, email: null });
    const [link, yt] = await Promise.all([getLink(u), getYoutubeLink(u)]);
    return Response.json({ configured: true, connected: !!link, email: link?.email ?? null, drive: !!link?.scopes?.includes(DRIVE_SCOPE), tasks: !!link?.scopes?.split(" ").includes(TASKS_SCOPE), youtube: !!yt, youtubeEmail: yt?.email ?? null });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const u = await requireUser(req);
    if (u && new URL(req.url).searchParams.get("kind") === "youtube") await unlinkYoutube(u);
    else if (u) await unlink(u);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
