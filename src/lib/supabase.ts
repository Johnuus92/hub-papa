import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Client Supabase, oppure null se le variabili d'ambiente non sono impostate. */
export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key) : null;
