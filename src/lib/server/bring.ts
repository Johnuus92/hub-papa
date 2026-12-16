import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decrypt, encrypt } from "./crypto";

/**
 * Bring! (lista della spesa) — interfaccia NON ufficiale, la stessa usata dall'integrazione
 * Bring di Home Assistant (libreria bring-api, MIT). Si entra con email e password dell'account
 * Bring dell'utente. Se Bring la cambia, il collegamento si ferma: le liste non si perdono.
 */
const BASE = "https://api.getbring.com/rest/";
const KEY = "cof4Nc6D8saplXjE3h3HXqHH8m7VU2i1Gs0g85Sp"; // chiave pubblica dei client Bring (come in bring-api)
const LOCALES = "https://web.getbring.com/locale/";
const NO_TRANSLATION = "de-CH"; // i nomi del catalogo Bring sono in tedesco svizzero

export interface BringSession {
  uuid: string;
  publicUuid: string;
  access: string;
  refresh: string;
  exp: number; // ms
  country: string;
}
export interface BringLink {
  list_id: string;
  bring_list: string;
  bring_name: string;
  email: string;
  password_enc: string;
  session_enc: string | null;
  locale: string | null;
}
export interface BringRawItem {
  uuid?: string;
  itemId: string;
  specification?: string;
}

function headers(s?: BringSession, extra: Record<string, string> = {}) {
  return {
    "X-BRING-API-KEY": KEY,
    "X-BRING-CLIENT": "android",
    "X-BRING-APPLICATION": "bring",
    "X-BRING-COUNTRY": s?.country ?? "IT",
    ...(s ? { "X-BRING-USER-UUID": s.uuid, "X-BRING-PUBLIC-USER-UUID": s.publicUuid, Authorization: `Bearer ${s.access}` } : {}),
    ...extra,
  };
}

async function authCall(path: string, body: Record<string, string>, s?: BringSession) {
  const r = await fetch(BASE + path, {
    method: "POST",
    headers: headers(s, { "Content-Type": "application/x-www-form-urlencoded" }),
    body: new URLSearchParams(body).toString(),
    cache: "no-store",
  });
  if (r.status === 401 || r.status === 400) throw new Error("Bring: email o password non corrette");
  if (!r.ok) throw new Error(`Bring non risponde (${r.status})`);
  return (await r.json()) as { uuid?: string; publicUuid?: string; access_token: string; refresh_token?: string; expires_in: number };
}

export async function bringLogin(email: string, password: string): Promise<BringSession> {
  const d = await authCall("v2/bringauth", { email, password });
  const s: BringSession = { uuid: d.uuid!, publicUuid: d.publicUuid!, access: d.access_token, refresh: d.refresh_token ?? "", exp: Date.now() + d.expires_in * 1000, country: "IT" };
  try {
    const acc = (await call(s, "GET", `v2/bringusers/${s.uuid}`)) as { userLocale?: { country?: string } };
    if (acc?.userLocale?.country) s.country = acc.userLocale.country;
  } catch {
    /* resta IT */
  }
  return s;
}

async function call(s: BringSession, method: string, path: string, body?: unknown) {
  const r = await fetch(BASE + path, {
    method,
    headers: headers(s, body ? { "Content-Type": "application/json" } : {}),
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (r.status === 401) throw Object.assign(new Error("Bring: accesso scaduto"), { expired: true });
  if (!r.ok) throw new Error(`Bring non risponde (${r.status})`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** Sessione valida per un collegamento: rinnova il token o rifà l'accesso, e la salva cifrata. */
export async function sessionFor(db: SupabaseClient, link: BringLink): Promise<BringSession> {
  let s: BringSession | null = null;
  try {
    s = link.session_enc ? (JSON.parse(decrypt(link.session_enc)) as BringSession) : null;
  } catch {
    s = null;
  }
  if (s && s.exp > Date.now() + 60_000) return s;
  let fresh: BringSession | null = null;
  if (s?.refresh) {
    try {
      const d = await authCall("v2/bringauth/token", { grant_type: "refresh_token", refresh_token: s.refresh }, s);
      fresh = { ...s, access: d.access_token, refresh: d.refresh_token ?? s.refresh, exp: Date.now() + d.expires_in * 1000 };
    } catch {
      fresh = null;
    }
  }
  fresh ??= await bringLogin(link.email, decrypt(link.password_enc));
  await db.from("bring_links").update({ session_enc: encrypt(JSON.stringify(fresh)), updated_at: new Date().toISOString() }).eq("list_id", link.list_id);
  return fresh;
}

/** Riprova una volta con un nuovo accesso se il token è scaduto. */
export async function withSession<T>(db: SupabaseClient, link: BringLink, f: (s: BringSession) => Promise<T>): Promise<T> {
  const s = await sessionFor(db, link);
  try {
    return await f(s);
  } catch (e) {
    if (!(e as { expired?: boolean }).expired) throw e;
    const again = await bringLogin(link.email, decrypt(link.password_enc));
    await db.from("bring_links").update({ session_enc: encrypt(JSON.stringify(again)) }).eq("list_id", link.list_id);
    return f(again);
  }
}

export async function bringLists(s: BringSession) {
  const d = (await call(s, "GET", `bringusers/${s.uuid}/lists`)) as { lists?: { listUuid: string; name: string }[] };
  return (d?.lists ?? []).map((l) => ({ uuid: l.listUuid, name: l.name }));
}

/** Lingua degli articoli della lista (it-IT di solito). */
export async function listLocale(s: BringSession, list: string): Promise<string> {
  try {
    const d = (await call(s, "GET", `bringusersettings/${s.uuid}`)) as {
      usersettings?: { key: string; value: string }[];
      userlistsettings?: { listUuid: string; usersettings: { key: string; value: string }[] }[];
    };
    const ls = d?.userlistsettings?.find((x) => x.listUuid === list)?.usersettings.find((x) => x.key === "listArticleLanguage")?.value;
    return ls || "it-IT";
  } catch {
    return "it-IT";
  }
}

export async function bringItems(s: BringSession, list: string) {
  const d = (await call(s, "GET", `v2/bringlists/${list}`)) as { items?: { purchase?: BringRawItem[]; recently?: BringRawItem[] } };
  return { purchase: d?.items?.purchase ?? [], recently: d?.items?.recently ?? [] };
}

export type BringOp = "TO_PURCHASE" | "TO_RECENTLY" | "REMOVE";
export async function bringChange(s: BringSession, list: string, changes: { itemId: string; spec: string; uuid: string; operation: BringOp }[]) {
  if (!changes.length) return;
  await call(s, "PUT", `v2/bringlists/${list}/items`, {
    changes: changes.map((c) => ({ accuracy: "0.0", altitude: "0.0", latitude: "0.0", longitude: "0.0", ...c })),
    sender: "",
  });
}

// ——— Nomi degli articoli: Bring salva gli articoli del catalogo col nome tedesco ———
const dicts = new Map<string, { at: number; to: Map<string, string>; from: Map<string, string> }>();
export async function translator(locale: string) {
  if (locale === NO_TRANSLATION) return { toHub: (x: string) => x, toBring: (x: string) => x };
  let d = dicts.get(locale);
  if (!d || Date.now() - d.at > 7 * 86400_000) {
    try {
      const r = await fetch(`${LOCALES}articles.${locale}.json`, { next: { revalidate: 86400 } });
      const j = r.ok ? ((await r.json()) as Record<string, string>) : {};
      d = { at: Date.now(), to: new Map(Object.entries(j)), from: new Map(Object.entries(j).map(([k, v]) => [v.toLowerCase(), k])) };
      dicts.set(locale, d);
    } catch {
      d = { at: 0, to: new Map(), from: new Map() };
    }
  }
  const dd = d;
  return {
    toHub: (id: string) => dd.to.get(id) ?? id,
    toBring: (name: string) => dd.from.get(name.trim().toLowerCase()) ?? name.trim(),
  };
}
