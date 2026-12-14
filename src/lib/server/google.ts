import "server-only";
import { createHash } from "node:crypto";
import { userClient, type AuthUser } from "./auth";
import { decrypt, encrypt } from "./crypto";

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar",
  // solo i file creati dall'hub (cartella «Hub personale» su Drive): non vede il resto del Drive
  "https://www.googleapis.com/auth/drive.file",
  // sola lettura di YouTube: serve per importare le iscrizioni ai canali
  "https://www.googleapis.com/auth/youtube.readonly",
];
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const YOUTUBE_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

export const googleConfigured = () => !!(CLIENT_ID && CLIENT_SECRET && process.env.HUB_SECRET && process.env.NEXT_PUBLIC_SUPABASE_URL);

export function authUrl(redirectUri: string, state: string) {
  const qs = new URLSearchParams({
    client_id: CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${qs}`;
}

interface TokenResp {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  id_token?: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResp> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID!, client_secret: CLIENT_SECRET!, ...body }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json()) as TokenResp;
  if (!res.ok || data.error) throw new Error(`Google: ${data.error_description ?? data.error ?? res.status}`);
  return data;
}

const accessCache = new Map<string, { token: string; exp: number }>();

/** Scambia il codice di autorizzazione e salva il collegamento (token cifrato) per l'utente. */
export async function linkAccount(u: AuthUser, code: string, redirectUri: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri });
  if (!t.refresh_token) throw new Error("Google non ha restituito l'autorizzazione permanente: scollega l'app dal tuo account Google e riprova");
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${t.access_token}` } }).then((r) => r.json() as Promise<{ email?: string }>);
  const { error } = await userClient(u).from("google_links").upsert({
    user_id: u.id,
    email: info.email ?? null,
    refresh_token_enc: encrypt(t.refresh_token),
    scopes: t.scope ?? GOOGLE_SCOPES.join(" "),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Salvataggio collegamento: ${error.message}`);
  accessCache.set(u.id, { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 });
  return { email: info.email ?? null };
}

export async function getLink(u: AuthUser) {
  const { data, error } = await userClient(u).from("google_links").select("email, refresh_token_enc, hub_calendar_id, scopes").eq("user_id", u.id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as { email: string | null; refresh_token_enc: string; hub_calendar_id: string | null; scopes: string | null } | null;
}

export async function setHubCalendarId(u: AuthUser, id: string) {
  await userClient(u).from("google_links").update({ hub_calendar_id: id }).eq("user_id", u.id);
}

export async function unlink(u: AuthUser) {
  const link = await getLink(u);
  if (link) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(decrypt(link.refresh_token_enc))}`, { method: "POST" });
    } catch {
      /* già revocato */
    }
  }
  accessCache.delete(u.id);
  await userClient(u).from("google_links").delete().eq("user_id", u.id);
}

export class NotLinked extends Error {
  name = "NotLinked";
}

async function accessToken(u: AuthUser): Promise<string> {
  const c = accessCache.get(u.id);
  if (c && c.exp > Date.now()) return c.token;
  const link = await getLink(u);
  if (!link) throw new NotLinked("Account Google non collegato");
  const t = await tokenRequest({ refresh_token: decrypt(link.refresh_token_enc), grant_type: "refresh_token" });
  accessCache.set(u.id, { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 });
  return t.access_token;
}

/** Chiamata autenticata alle API Google per conto dell'utente. */
export async function gapi<T>(u: AuthUser, url: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken(u);
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: { message?: string } }).error?.message ?? `Google ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

/** Id evento Google deterministico (caratteri base32hex) a partire dalla chiave dell'hub. */
export const eventId = (key: string) => "hub" + createHash("sha1").update(key).digest("hex");
