import { requireSignedIn } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";

const STUN = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];

/**
 * Server per le chiamate (WebRTC). Di base solo STUN gratuiti: bastano quando i due sono su reti «normali».
 * Con le variabili CF_TURN_KEY_ID e CF_TURN_KEY_TOKEN (Cloudflare TURN, 1000 GB gratis) si aggiunge il relè,
 * che serve su reti più chiuse (alcune 4G/5G, uffici). Credenziali valide 12 ore.
 */
export async function GET(req: Request) {
  try {
    await requireSignedIn(req);
    const id = process.env.CF_TURN_KEY_ID;
    const token = process.env.CF_TURN_KEY_TOKEN;
    if (!id || !token) return Response.json({ iceServers: STUN, relay: false });
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 43200 }),
      cache: "no-store",
    });
    if (!r.ok) return Response.json({ iceServers: STUN, relay: false });
    const j = (await r.json()) as { iceServers?: RTCIceServer[] | RTCIceServer };
    const list = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
    return Response.json({ iceServers: [...list, ...STUN], relay: true });
  } catch (e) {
    return fail(e, 401);
  }
}
