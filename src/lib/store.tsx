"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { DEFAULT_STATE } from "./defaults";
import { MODULES } from "@/modules/registry";
import { supabase } from "./supabase";
import type { HubState } from "./types";

const STORAGE_KEY = "hub-papa:stato";

/** Unisce uno stato salvato con i valori predefiniti e con i moduli del registro. */
function normalize(saved: Partial<HubState> | null): HubState {
  const base: HubState = {
    ...DEFAULT_STATE,
    ...saved,
    settings: { ...DEFAULT_STATE.settings, ...(saved?.settings ?? {}) },
    budget: {
      categories: saved?.budget?.categories ?? DEFAULT_STATE.budget.categories,
      transactions: saved?.budget?.transactions ?? [],
    },
    news: { ...DEFAULT_STATE.news, ...(saved?.news ?? {}) },
    media: { ...DEFAULT_STATE.media, ...(saved?.media ?? {}) },
    interests: { ...DEFAULT_STATE.interests, ...(saved?.interests ?? {}) },
    markets: { ...DEFAULT_STATE.markets, ...(saved?.markets ?? {}) },
    portfolios: {
      ...DEFAULT_STATE.portfolios,
      ...(saved?.portfolios ?? {}),
      projection: { ...DEFAULT_STATE.portfolios.projection, ...(saved?.portfolios?.projection ?? {}) },
    },
  } as HubState;
  const known = new Set(Object.keys(MODULES));
  const layout = (base.layout ?? []).filter((s) => known.has(s.id));
  for (const id of Object.keys(MODULES)) {
    if (!layout.some((s) => s.id === id)) {
      layout.push({ id, visible: false, size: MODULES[id].defaultSize });
    }
  }
  return { ...base, layout };
}

interface HubContextValue {
  state: HubState;
  ready: boolean;
  update: (fn: (s: HubState) => HubState) => void;
  session: Session | null;
  cloudEnabled: boolean;
  syncStatus: "locale" | "sincronizzato" | "salvataggio" | "errore";
}

const HubContext = createContext<HubContextValue | null>(null);

export function HubProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HubState>(DEFAULT_STATE);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [syncStatus, setSyncStatus] =
    useState<HubContextValue["syncStatus"]>("locale");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Caricamento iniziale dal browser
  useEffect(() => {
    let saved: Partial<HubState> | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch {
      saved = null;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura una tantum da localStorage
    setState(normalize(saved));
    setReady(true);
  }, []);

  // Sessione Supabase (facoltativa)
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Al login: scarica lo stato remoto se più recente
  useEffect(() => {
    if (!supabase || !session || !ready) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("hub_state")
        .select("state, updated_at")
        .eq("user_id", session.user.id)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        setSyncStatus("errore");
        return;
      }
      if (data?.state) {
        const remote = normalize(data.state as HubState);
        setState((local) =>
          (remote.updatedAt ?? 0) > (local.updatedAt ?? 0) ? remote : local,
        );
      }
      setSyncStatus("sincronizzato");
    })();
    return () => {
      cancelled = true;
    };
  }, [session, ready]);

  // Salvataggio: sempre nel browser, e su Supabase se c'è una sessione
  useEffect(() => {
    if (!ready || state.updatedAt === 0) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* spazio esaurito o modalità privata */
    }
    const client = supabase;
    if (!client || !session) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setSyncStatus("salvataggio");
      const { error } = await client.from("hub_state").upsert({
        user_id: session.user.id,
        state,
        updated_at: new Date(state.updatedAt).toISOString(),
      });
      setSyncStatus(error ? "errore" : "sincronizzato");
    }, 1200);
  }, [state, ready, session]);

  const update = useCallback((fn: (s: HubState) => HubState) => {
    setState((prev) => ({ ...fn(prev), updatedAt: Date.now() }));
  }, []);

  return (
    <HubContext.Provider
      value={{
        state,
        ready,
        update,
        session,
        cloudEnabled: !!supabase,
        syncStatus,
      }}
    >
      {children}
    </HubContext.Provider>
  );
}

export function useHub(): HubContextValue {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error("useHub va usato dentro HubProvider");
  return ctx;
}
