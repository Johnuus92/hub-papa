import "server-only";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const client = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
const verified = new Map<string, { id: string; exp: number }>(); // token → utente e scadenza

export class Unauthorized extends Error {}

/**
 * Con Supabase configurato, le API interne rispondono solo agli utenti connessi.
 * Senza Supabase (uso locale) sono aperte.
 */
export interface AuthUser {
  id: string;
  token: string;
}

export async function requireUser(req: Request): Promise<AuthUser | null> {
  if (!client) return null;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Unauthorized("Accesso richiesto");
  const hit = verified.get(token);
  if (hit && hit.exp > Date.now()) return { id: hit.id, token };
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Unauthorized("Sessione non valida, accedi di nuovo");
  verified.set(token, { id: data.user.id, exp: Date.now() + 5 * 60 * 1000 });
  if (verified.size > 500) for (const k of [...verified.keys()].slice(0, 250)) verified.delete(k);
  return { id: data.user.id, token };
}

/** Come requireUser, ma serve per forza un utente connesso (non funziona in modalità locale). */
export async function requireSignedIn(req: Request): Promise<AuthUser> {
  const u = await requireUser(req);
  if (!u) throw new Error("Questa funzione richiede l'accesso con Google (Supabase non configurato)");
  return u;
}

/** Client Supabase che agisce come l'utente (rispetta le regole RLS). */
export function userClient(u: AuthUser) {
  return createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${u.token}` } } });
}
