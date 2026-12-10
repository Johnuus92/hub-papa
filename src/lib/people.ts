"use client";

import { useEffect, useState } from "react";
import { useHub } from "./store";
import { supabase } from "./supabase";
import type { Profile } from "./chat";

let cache: Profile[] | null = null;
let pending: Promise<Profile[]> | null = null;

async function load(): Promise<Profile[]> {
  if (!supabase) return [];
  const { data } = await supabase.from("hub_profiles").select("user_id,name,avatar_url").order("name");
  cache = (data ?? []) as Profile[];
  return cache;
}

/** Gli altri utenti dell'hub (per taggarli o scrivergli). Vuoto senza accesso con Google. */
export function useProfiles(includeMe = false) {
  const { session } = useHub();
  const uid = session?.user.id;
  const [list, setList] = useState<Profile[]>(cache ?? []);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    pending ??= load().finally(() => setTimeout(() => (pending = null), 60_000));
    pending.then((p) => alive && setList(p));
    return () => {
      alive = false;
    };
  }, [uid]);
  return { profiles: includeMe ? list : list.filter((p) => p.user_id !== uid), uid, enabled: !!supabase && !!uid };
}

export const personName = (profiles: Profile[], id: string) => profiles.find((p) => p.user_id === id)?.name || "Utente";
