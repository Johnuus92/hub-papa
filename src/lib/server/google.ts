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
  // Google Tasks: le attività dell'hub nella lista «Hub personale»
  "https://www.googleapis.com/auth/tasks",
];
/** YouTube va chiesto a parte: Google rifiuta drive.file e youtube.readonly nella stessa richiesta. */
export const YOUTUBE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/youtube.readonly"];
export type LinkKind = "main" | "youtube";
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const TASKS_SCOPE = "https://www.googleapis.com/auth/tasks";
export const YOUTUBE_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

export const googleConfigured = () => !!(CLIENT_ID && CLIENT_SECRET && process.env.HUB_SECRET && process.env.NEXT_PUBLIC_SUPABASE_URL);

export function authUrl(redirectUri: string, state: string, kind: LinkKind = "main") {
  const qs = new URLSearchParams({
    client_id: CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: (kind === "youtube" ? YOUTUBE_SCOPES : GOOGLE_SCOPES).join(" "),
    access_type: "offline",
    prompt: kind === "youtube" ? "consent select_account" : "consent",
    // per YouTube niente unione con i permessi già dati (Drive): Google non le accetta insieme
    include_granted_scopes: kind === "youtube" ? "false" : "true",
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
export async function linkAccount(u: AuthUser, code: string, redirectUri: string, kind: LinkKind = "main") {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri });
  if (!t.refresh_token) throw new Error("Google non ha restituito l'autorizzazione permanente: scollega l'app dal tuo account Google e riprova");
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${t.access_token}` } }).then((r) => r.json() as Promise<{ email?: string }>);
  if (kind === "youtube") {
    const { error } = await userClient(u).from("youtube_links").upsert({
      user_id: u.id,
      email: info.email ?? null,
      refresh_token_enc: encrypt(t.refresh_token),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(`Salvataggio collegamento YouTube: ${error.message}`);
    accessCache.set(`yt:${u.id}`, { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 });
    return { email: info.email ?? null };
  }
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

export async function getYoutubeLink(u: AuthUser) {
  const { data, error } = await userClient(u).from("youtube_links").select("email, refresh_token_enc").eq("user_id", u.id).maybeSingle();
  if (error) return null; // tabella non ancora creata: come non collegato
  return data as { email: string | null; refresh_token_enc: string } | null;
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
  await unlinkYoutube(u);
}

export async function unlinkYoutube(u: AuthUser) {
  const yt = await getYoutubeLink(u);
  if (yt) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(decrypt(yt.refresh_token_enc))}`, { method: "POST" });
    } catch {
      /* già revocato */
    }
    await userClient(u).from("youtube_links").delete().eq("user_id", u.id);
  }
  accessCache.delete(`yt:${u.id}`);
}

export class NotLinked extends Error {
  name = "NotLinked";
}

async function accessToken(u: AuthUser, kind: LinkKind = "main"): Promise<string> {
  const key = kind === "youtube" ? `yt:${u.id}` : u.id;
  const c = accessCache.get(key);
  if (c && c.exp > Date.now()) return c.token;
  const link = kind === "youtube" ? await getYoutubeLink(u) : await getLink(u);
  if (!link) throw new NotLinked(kind === "youtube" ? "YouTube non collegato" : "Account Google non collegato");
  const t = await tokenRequest({ refresh_token: decrypt(link.refresh_token_enc), grant_type: "refresh_token" });
  accessCache.set(key, { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 });
  return t.access_token;
}

/** Chiamata autenticata alle API Google per conto dell'utente (kind "youtube" usa il collegamento YouTube separato). */
export async function gapi<T>(u: AuthUser, url: string, init: RequestInit = {}, kind: LinkKind = "main"): Promise<T> {
  const token = await accessToken(u, kind);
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
