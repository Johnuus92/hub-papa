"use client";

import { useEffect, useRef } from "react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { HubState } from "@/lib/types";

/**
 * Sul telefono l'app resta sospesa in memoria anche per giorni. Quando torna in primo piano
 * rilegge i dati dal server: se nel frattempo sono stati cambiati dal computer, si usano quelli
 * (altrimenti la prima modifica fatta sul telefono li sovrascriverebbe).
 */
export function useForegroundRefresh() {
  const { session, ready, state, update } = useHub();
  const uid = session?.user.id;
  const cur = useRef(state.updatedAt);
  useEffect(() => {
    cur.current = state.updatedAt;
  }, [state.updatedAt]);
  useEffect(() => {
    if (!supabase || !uid || !ready) return;
    const client = supabase;
    let last = 0;
    const check = async () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 5000) return;
      last = Date.now();
      const { data } = await client.from("hub_state").select("state").eq("user_id", uid).maybeSingle();
      const remote = data?.state as HubState | undefined;
      if (remote && (remote.updatedAt ?? 0) > cur.current) update(() => remote);
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
    };
  }, [uid, ready, update]);
}
