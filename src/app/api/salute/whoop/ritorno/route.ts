import { whoopFinish } from "@/lib/server/health";

/** Whoop rimanda qui dopo il permesso (anche su iPhone, in Safari): salva e mostra l'esito. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state") ?? "";
  const done = (q: string) => Response.redirect(`${u.origin}/salute/collegato?${q}`, 303);
  if (!code) return done(`fonte=whoop&errore=${encodeURIComponent(u.searchParams.get("error_description") ?? "Permesso non concesso")}`);
  try {
    await whoopFinish(code, state, u.origin);
    return done("fonte=whoop");
  } catch (e) {
    return done(`fonte=whoop&errore=${encodeURIComponent(e instanceof Error ? e.message : "Errore imprevisto")}`);
  }
}
