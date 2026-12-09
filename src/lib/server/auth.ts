import "server-only";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const client = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
const verified = new Map<string, number>(); // token → scadenza (ms)

export class Unauthorized extends Error {}

/**
 * Con Supabase configurato, le API interne rispondono solo agli utenti connessi.
 * Senza Supabase (uso locale) sono aperte.
 */
export async function requireUser(req: Request): Promise<void> {
  if (!client) return;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Unauthorized("Accesso richiesto");
  const exp = verified.get(token);
  if (exp && exp > Date.now()) return;
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Unauthorized("Sessione non valida, accedi di nuovo");
  verified.set(token, Date.now() + 5 * 60 * 1000);
  if (verified.size > 500) for (const k of [...verified.keys()].slice(0, 250)) verified.delete(k);
}
