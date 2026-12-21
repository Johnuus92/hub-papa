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
import { DEFAULT_LINKS, DEFAULT_STATE } from "./defaults";
import { ensurePresets } from "./scadenze-italia";
import { migrateWork } from "./work";
import { MODULES } from "@/modules/registry";
import { supabase } from "./supabase";
import { mergeStates, same } from "./sync-merge";
import type { HubState } from "./types";
import { themeOf } from "./themes";

/** Alzarla quando cambia il modo di salvare: il database rifiuterà i salvataggi delle schede rimaste alla versione prima. */
const SYNC_VERSION = 2;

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
    notifications: { ...DEFAULT_STATE.notifications, ...(saved?.notifications ?? {}) },
    calendar: { ...DEFAULT_STATE.calendar, ...(saved?.calendar ?? {}) },
    shared: { ...DEFAULT_STATE.shared, ...(saved?.shared ?? {}) },
    parcels: { ...DEFAULT_STATE.parcels, ...(saved?.parcels ?? {}) },
    shopping: { ...DEFAULT_STATE.shopping, ...(saved?.shopping ?? {}) },
    chat: { ...DEFAULT_STATE.chat, ...(saved?.chat ?? {}) },
    games: { ...DEFAULT_STATE.games, ...(saved?.games ?? {}) },
    work: { ...DEFAULT_STATE.work, ...(saved?.work ?? {}) },
    job: { ...DEFAULT_STATE.job, ...(saved?.job ?? {}), allowance: { ...DEFAULT_STATE.job.allowance, ...(saved?.job?.allowance ?? {}) } },
    pages: { ...DEFAULT_STATE.pages, ...(saved?.pages ?? {}) },
    sport: { ...DEFAULT_STATE.sport, ...(saved?.sport ?? {}) },
    radio: { ...DEFAULT_STATE.radio, ...(saved?.radio ?? {}) },
    portfolios: {
      ...DEFAULT_STATE.portfolios,
      ...(saved?.portfolios ?? {}),
      projection: { ...DEFAULT_STATE.portfolios.projection, ...(saved?.portfolios?.projection ?? {}) },
    },
  } as HubState;
  // tema: i temi eliminati (e i vecchi «chiaro»/«scuro») diventano Obsidian; chiaro/scuro segue il tema
  // chi usava i temi originali (nessun tema a colori scelto) resta sul Classico chiaro o scuro
  const old = saved?.settings;
  const tema = themeOf(old && !old.skin && old.theme ? (old.theme === "scuro" ? "classico-scuro" : "classico") : base.settings.skin);
  base.settings = { ...base.settings, skin: tema.id, theme: tema.mode };
  // i siti preferiti preimpostati di una volta si tolgono: ora li sceglie la persona
  if (base.links?.length === DEFAULT_LINKS.length && base.links.every((l, i) => l.id === DEFAULT_LINKS[i].id && l.url === DEFAULT_LINKS[i].url)) base.links = [];
  const known = new Set(Object.keys(MODULES));
  // «Oggi e mercati» è stato unito a «Mercati»: se il primo era visibile, resta visibile il secondo
  const hadClock = (base.layout ?? []).some((s) => s.id === "orologio" && s.visible);
  const layout = (base.layout ?? []).filter((s) => known.has(s.id)).map((s) => (s.id === "mercati" && hadClock ? { ...s, visible: true } : s));
  for (const id of Object.keys(MODULES)) {
    if (!layout.some((s) => s.id === id)) {
      // «Le mie squadre» è nuovo e richiesto per la home: compare già acceso
      layout.push({ id, visible: id === "squadre", size: MODULES[id].defaultSize });
    }
  }
  // pacchi segnati «Ritirato» dalle Notifiche prima del 21 dic: risultano consegnati anche in Spedizioni
  const edits = { ...(base.parcels?.edits ?? {}) };
  let fixed = false;
  for (const k of base.notifications?.dismissed ?? []) {
    const m = /^pk:(.+):ritiro$/.exec(k);
    if (m && !edits[m[1]]?.status) {
      edits[m[1]] = { ...edits[m[1]], status: "consegnato" };
      fixed = true;
    }
  }
  const parcels = fixed ? { ...base.parcels, edits } : base.parcels;
  return migrateWork(ensurePresets({ ...base, parcels, layout }));
}

type AuthStatus = "verifica" | "ospite" | "connesso" | "locale";

interface HubContextValue {
  state: HubState;
  ready: boolean;
  update: (fn: (s: HubState) => HubState) => void;
  session: Session | null;
  authStatus: AuthStatus;
  cloudEnabled: boolean;
  syncStatus: "locale" | "sincronizzato" | "salvataggio" | "errore";
  signInWithGoogle: () => Promise<string | null>;
  signInWithPassword: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const HubContext = createContext<HubContextValue | null>(null);

const userKey = (uid: string) => `${STORAGE_KEY}:${uid}`;
const baseKey = (uid: string) => `${STORAGE_KEY}:${uid}:server`;

function readLocal(key: string): Partial<HubState> | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<HubState>) : null;
  } catch {
    return null;
  }
}

export function HubProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HubState>(DEFAULT_STATE);
  const [loadedFor, setLoadedFor] = useState<string | null>(null); // "locale" oppure id utente
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabase);
  const [syncStatus, setSyncStatus] = useState<HubContextValue["syncStatus"]>("locale");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uid = session?.user.id ?? null;

  // Senza Supabase: modalità locale, un solo utente nel browser
  useEffect(() => {
    if (supabase) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura una tantum da localStorage
    setState(normalize(readLocal(STORAGE_KEY)));
    setLoadedFor("locale");
  }, []);

  // Sessione Supabase
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthChecked(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setAuthChecked(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Ultima copia letta dal server (o salvata): serve a capire cosa è cambiato qui e cosa altrove
  const baseRef = useRef<HubState | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const setBase = useCallback((b: HubState, id: string) => {
    baseRef.current = b;
    try {
      localStorage.setItem(baseKey(id), JSON.stringify(b));
    } catch {
      /* spazio esaurito o modalità privata */
    }
  }, []);

  // Cambio utente: carica i suoi dati (copia locale subito, poi quella sul server)
  useEffect(() => {
    if (!supabase) return;
    if (!uid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reazione al cambio di utente (sistema esterno)
      setLoadedFor(null);
      setState(DEFAULT_STATE);
      baseRef.current = null;
      return;
    }
    let cancelled = false;
    const cached = readLocal(userKey(uid));
    const cachedBase = readLocal(baseKey(uid));
    baseRef.current = cachedBase ? normalize(cachedBase) : null;
    if (cached) {
      setState(normalize(cached));
      setLoadedFor(uid);
    }
    (async () => {
      const { data, error } = await supabase!.from("hub_state").select("state").eq("user_id", uid).maybeSingle();
      if (cancelled) return;
      if (error) {
        setSyncStatus("errore");
        if (!cached) {
          setState(normalize(null));
          setLoadedFor(uid);
        }
        return;
      }
      if (data?.state) {
        const remote = normalize(data.state as HubState);
        const base = baseRef.current;
        setBase(remote, uid);
        // modifiche fatte qui e non ancora salvate: si uniscono a quelle arrivate dagli altri dispositivi.
        // Senza la copia del server di riferimento (primo avvio di questa versione) non si sa cosa è cambiato qui:
        // si tiene quella del server, a meno che la copia locale sia più recente.
        setState((local) => {
          if (!cached || same(local, remote)) return remote;
          if (base) return same(local, base) ? remote : mergeStates(base, local, remote);
          return (local.updatedAt ?? 0) > (remote.updatedAt ?? 0) ? local : remote;
        });
      } else if (!cached) {
        // Primo accesso: se in questo browser c'erano dati usati senza account, li porta nel nuovo account
        const anon = readLocal(STORAGE_KEY);
        const start = normalize(anon);
        setState({ ...start, updatedAt: Date.now() });
        if (anon) localStorage.removeItem(STORAGE_KEY);
      }
      setLoadedFor(uid);
      setSyncStatus("sincronizzato");
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, setBase]);

  const ready = supabase ? !!uid && loadedFor === uid : loadedFor === "locale";

  /** Porta qui le modifiche fatte su un altro dispositivo, senza perdere quelle fatte qui. */
  const pullRemote = useCallback(
    async (given?: HubState): Promise<boolean> => {
      const client = supabase;
      if (!client || !uid) return false;
      let raw = given;
      if (!raw) {
        const { data, error } = await client.from("hub_state").select("state").eq("user_id", uid).maybeSingle();
        if (error || !data?.state) return false;
        raw = data.state as HubState;
      }
      const base = baseRef.current;
      const remote = normalize(raw);
      // niente di nuovo (si confronta il contenuto: gli orologi dei dispositivi possono non coincidere)
      if (base && ((raw.updatedAt ?? 0) === (base.updatedAt ?? 0) || same(remote, base))) return false;
      const local = stateRef.current;
      const merged = !base || same(local, base) ? remote : mergeStates(base, local, remote);
      setBase(remote, uid);
      stateRef.current = merged;
      setState(merged);
      return true;
    },
    [uid, setBase],
  );

  // Aggiornamenti dal vivo: quando un altro dispositivo salva, qui arriva subito la novità.
  // Sul telefono la connessione si ferma con l'app in secondo piano: al ritorno si rilegge.
  useEffect(() => {
    const client = supabase;
    if (!client || !uid || !ready) return;
    let last = 0;
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 3000) return;
      last = Date.now();
      void pullRemote();
    };
    const ch = client
      .channel(`stato-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "hub_state", filter: `user_id=eq.${uid}` }, (p) => {
        const st = (p.new as { state?: HubState } | null)?.state;
        void pullRemote(st && typeof st === "object" ? st : undefined);
      })
      .subscribe();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("online", check);
    const t = setInterval(check, 60_000);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("online", check);
      void client.removeChannel(ch);
    };
  }, [uid, ready, pullRemote]);

  // Salvataggio: copia nel browser + Supabase per l'utente connesso
  useEffect(() => {
    if (!ready || state.updatedAt === 0) return;
    try {
      localStorage.setItem(uid ? userKey(uid) : STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* spazio esaurito o modalità privata */
    }
    const client = supabase;
    if (!client || !uid) return;
    if (baseRef.current && same(state, baseRef.current)) return; // è la copia del server: niente da salvare
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setSyncStatus("salvataggio");
      // prima di scrivere si guarda se un altro dispositivo ha salvato nel frattempo, per non cancellarne le modifiche
      const { data: cur } = await client.from("hub_state").select("updated_at").eq("user_id", uid).maybeSingle();
      const base = baseRef.current;
      if (cur && base && new Date(cur.updated_at as string).getTime() !== (base.updatedAt ?? 0)) {
        if ((await pullRemote()) && !same(stateRef.current, baseRef.current)) {
          // lo stato unito verrà salvato dal prossimo giro di questo effetto
          setSyncStatus("sincronizzato");
          return;
        }
      }
      const toSave = { ...stateRef.current, sync: SYNC_VERSION };
      const { error } = await client.from("hub_state").upsert({
        user_id: uid,
        state: toSave,
        updated_at: new Date(toSave.updatedAt).toISOString(),
      });
      if (!error) setBase(toSave, uid);
      // il database rifiuta i salvataggi di una versione vecchia dell'hub (scheda aperta da prima di un aggiornamento):
      // si ricarica la pagina, così non si cancellano le modifiche fatte con la versione nuova
      else if (/versione vecchia/i.test(error.message)) window.location.reload();
      setSyncStatus(error ? "errore" : "sincronizzato");
    }, 1200);
  }, [state, ready, uid, pullRemote, setBase]);

  const update = useCallback((fn: (s: HubState) => HubState) => {
    setState((prev) => ({ ...fn(prev), updatedAt: Date.now() }));
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return "Accesso non configurato";
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    return error ? error.message : null;
  }, []);
  // accesso con email e password: solo per gli account creati a mano (per esempio l'utente di prova)
  const signInWithPassword = useCallback(async (email: string, password: string) => {
    if (!supabase) return "Accesso non configurato";
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return error ? (/invalid/i.test(error.message) ? "Email o password non corrette" : error.message) : null;
  }, []);

  const signOut = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await supabase?.auth.signOut();
  }, []);

  const authStatus: AuthStatus = !supabase ? "locale" : !authChecked ? "verifica" : uid ? "connesso" : "ospite";

  return (
    <HubContext.Provider
      value={{ state, ready, update, session, authStatus, cloudEnabled: !!supabase, syncStatus, signInWithGoogle, signInWithPassword, signOut }}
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
