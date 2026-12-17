import "server-only";
import crypto from "node:crypto";

/**
 * Web Push fatto in casa (RFC 8291 cifratura aes128gcm + RFC 8292 VAPID), senza servizi
 * né librerie esterne: è quello che usa Safari su iPhone per le app aggiunte alla schermata Home.
 */

export interface PushSub {
  endpoint: string;
  p256dh: string; // chiave pubblica del dispositivo (base64url, 65 byte)
  auth: string; // segreto del dispositivo (base64url, 16 byte)
}
export interface Vapid {
  public: string; // base64url, 65 byte (non compressa)
  private: string; // base64url, 32 byte
  subject: string; // https://… o mailto:…
}

const b64u = (b: Buffer) => b.toString("base64url");
const unb64u = (s: string) => Buffer.from(s, "base64url");
const hmac = (key: Buffer, data: Buffer) => crypto.createHmac("sha256", key).update(data).digest();

/** Nuova coppia di chiavi VAPID (si crea una volta sola e resta nel database). */
export function makeVapid(): { public: string; private: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pub = publicKey.export({ format: "jwk" });
  const priv = privateKey.export({ format: "jwk" });
  return { public: b64u(Buffer.concat([Buffer.from([4]), unb64u(pub.x!), unb64u(pub.y!)])), private: priv.d! };
}

function vapidKey(v: Vapid) {
  const raw = unb64u(v.public);
  return crypto.createPrivateKey({ key: { kty: "EC", crv: "P-256", d: v.private, x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)) }, format: "jwk" });
}

/** Intestazione Authorization VAPID per il servizio push del dispositivo. */
export function vapidAuth(endpoint: string, v: Vapid, now = Date.now()): string {
  const aud = new URL(endpoint).origin;
  const head = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(Buffer.from(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: v.subject })));
  const sig = crypto.sign("sha256", Buffer.from(`${head}.${body}`), { key: vapidKey(v), dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${v.public}`;
}

/** Cifra il messaggio per un dispositivo (un solo record aes128gcm). */
export function encrypt(sub: PushSub, payload: Buffer, salt = crypto.randomBytes(16), ecdh?: crypto.ECDH): Buffer {
  if (!ecdh) {
    ecdh = crypto.createECDH("prime256v1");
    ecdh.generateKeys();
  }
  const uaPublic = unb64u(sub.p256dh);
  const authSecret = unb64u(sub.auth);
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

export type SendResult = "ok" | "dead" | "failed";

/** Spedisce una notifica. "dead": il dispositivo non è più iscritto e va tolto. */
export async function sendPush(sub: PushSub, data: unknown, v: Vapid, opts: { ttl?: number; urgency?: "normal" | "high"; topic?: string } = {}): Promise<SendResult> {
  const body = encrypt(sub, Buffer.from(JSON.stringify(data)));
  const headers: Record<string, string> = {
    Authorization: vapidAuth(sub.endpoint, v),
    "Content-Encoding": "aes128gcm",
    "Content-Type": "application/octet-stream",
    TTL: String(opts.ttl ?? 6 * 3600),
    Urgency: opts.urgency ?? "normal",
  };
  // il «topic» sostituisce una notifica non ancora consegnata con la stessa etichetta (max 32 caratteri base64url)
  if (opts.topic) headers.Topic = crypto.createHash("sha256").update(opts.topic).digest("base64url").slice(0, 32);
  try {
    const r = await fetch(sub.endpoint, { method: "POST", headers, body: new Uint8Array(body), signal: AbortSignal.timeout(10_000) });
    if (r.status === 404 || r.status === 410) return "dead";
    return r.ok ? "ok" : "failed";
  } catch {
    return "failed";
  }
}
