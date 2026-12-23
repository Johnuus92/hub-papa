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
import { ensureCategories } from "./budget";
import { DEFAULT_LINKS, DEFAULT_STATE } from "./defaults";
import { ensurePresets } from "./scadenze-italia";
import { migrateWork } from "./work";
import { MODULES } from "@/modules/registry";
import { supabase } from "./supabase";
import { addMissing } from "./versions";
import { mergeStates, sameContent } from "./sync-merge";
import type { HubState } from "./types";

/** Alzarla quando cambia il modo di salvare: il database rifiuterà i salvataggi delle schede rimaste alla versione prima. */
const SYNC_VERSION = 3;

const STORAGE_KEY = "hub-papa:stato";

/** Unisce uno stato salvato con i valori predefiniti e con i moduli del registro. */
function normalize(saved: Partial<HubState> | null): HubState {
  const base: HubState = {
    ...DEFAULT_STATE,
    ...saved,
    sync: SYNC_VERSION,
    settings: { ...DEFAULT_STATE.settings, ...(saved?.settings ?? {}) },
    budget: {
      categories: saved?.budget?.categories ?? DEFAULT_STATE.budget.categories,
      transactions: saved?.budget?.transactions ?? [],
      catVersion: saved?.budget?.catVersion,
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
  // i siti preferiti preimpostati di una volta si tolgono: ora li sceglie la persona
  if (base.links?.length === DEFAULT_LINKS.length && base.links.every((l, i) => l.id === DEFAULT_LINKS[i].id && l.url === DEFAULT_LINKS[i].url)) base.links = [];
  const known = new Set(Object.keys(MODULES));
  // «Oggi e mercati» è stato unito a «Mercati»: se il primo era visibile, resta visibile il secondo
  const hadClock = (base.layout ?? []).some((s) => s.id === "orologio" && s.visible);
  const layout = (base.layout ?? []).filter((s) => known.has(s.id)).map((s) => (s.id === "mercati" && hadClock ? { ...s, visible: true } : s));
  for (const id of Object.keys(MODULES)) {
    if (!layout.some((s) => s.id === id)) {
      // «Le mie squadre» e «Abitudini» sono nuovi e utili in home: compaiono già accesi (vuoti = solo un invito)
      layout.push({ id, visible: id === "squadre" || id === "abitudini", size: MODULES[id].defaultSize });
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
  return migrateWork(ensureCategories(ensurePresets({ ...base, parcels, layout })));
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

/** Fino alla versione 2 lo stato e la copia del server stavano in due chiavi separate. */
const oldStateKey = (uid: string) => `${STORAGE_KEY}:${uid}`;
const oldBaseKey = (uid: string) => `${STORAGE_KEY}:${uid}:server`;
const copyKey = (uid: string) => `hub-papa:copia:${uid}`;

function readLocal<T = Partial<HubState>>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Ultima copia letta dal server (o salvata) e la sua data, che identifica la versione salvata. */
interface Base {
  state: HubState;
  at: string;
}

/**
 * Copia tenuta nel browser: lo stato di questo dispositivo e la copia del server da cui è partito.
 * Stanno in un'unica voce perché vanno sempre d'accordo: uno stato vecchio accanto a una copia del server
 * più nuova farebbe sembrare «eliminato qui» tutto ciò che è stato aggiunto altrove.
 */
interface LocalCopy {
  state: Partial<HubState>;
  at: string | null;
  /** Assente quando lo stato è identico alla copia del server. */
  base?: Partial<HubState>;
}

/**
 * Riaprendo l'hub, da una copia vecchia non si accettano eliminazioni in massa: se a un elenco mancano almeno
 * questi elementi rispetto al server, si tengono. Eliminare davvero tante cose resta possibile con l'hub aperto.
 */
const MASS = 3;

function readCopy(uid: string): { state: HubState; base: Base | null } | null {
  const copy = readLocal<LocalCopy>(copyKey(uid));
  if (copy?.state) {
    const state = normalize(copy.state);
    if (!copy.at) return { state, base: null };
    const base = normalize(copy.base ?? copy.state);
    return { state: addMissing(base, state, MASS).state, base: { state: base, at: copy.at } };
  }
  const state = readLocal(oldStateKey(uid));
  if (!state) return null;
  const base = readLocal(oldBaseKey(uid));
  if (!base) return { state: normalize(state), base: null };
  // due voci scritte in momenti diversi: se lo stato è più vecchio della copia del server, vale quest'ultima
  const torn = (state.updatedAt ?? 0) < (base.updatedAt ?? 0);
  const from = normalize(base);
  return {
    // da queste copie non ci si fida di nessuna eliminazione: nel dubbio si tiene
    state: torn ? from : addMissing(from, normalize(state)).state,
    base: { state: from, at: new Date(base.updatedAt ?? 0).toISOString() },
  };
}

function writeCopy(uid: string, state: HubState, base: Base | null) {
  const copy: LocalCopy = { state, at: base?.at ?? null };
  if (base && !sameContent(state, base.state)) copy.base = base.state;
  try {
    localStorage.setItem(copyKey(uid), JSON.stringify(copy));
    localStorage.removeItem(oldStateKey(uid));
    localStorage.removeItem(oldBaseKey(uid));
  } catch {
    /* spazio esaurito o modalità privata: resta la copia precedente, vecchia ma coerente */
  }
}

const sameTime = (a: string, b: string) => a === b || new Date(a).getTime() === new Date(b).getTime();

export function HubProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HubState>(DEFAULT_STATE);
  const [loadedFor, setLoadedFor] = useState<string | null>(null); // "locale" oppure id utente
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabase);
  const [syncStatus, setSyncStatus] = useState<HubContextValue["syncStatus"]>("locale");
  const uid = session?.user.id ?? null;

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

  // Stato e copia del server cambiano sempre insieme e subito, senza aspettare che React ridisegni:
  // chi salva o unisce trova così due valori che vanno d'accordo.
  const stateRef = useRef<HubState>(DEFAULT_STATE);
  const baseRef = useRef<Base | null>(null);
  const uidRef = useRef<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(false);
  const commit = useCallback((next: HubState, base: Base | null = baseRef.current) => {
    stateRef.current = next;
    baseRef.current = base;
    setState(next);
  }, []);

  /** Accoglie una copia arrivata dal server, unendola alle modifiche fatte qui e non ancora salvate. */
  const absorb = useCallback(
    (raw: HubState, at: string) => {
      const remote = normalize(raw);
      const base = baseRef.current;
      const local = stateRef.current;
      const next = base && sameContent(local, base.state) ? remote : mergeStates(base?.state ?? null, local, remote);
      commit(sameContent(next, local) ? local : next, { state: remote, at });
    },
    [commit],
  );

  // Senza Supabase: modalità locale, un solo utente nel browser
  useEffect(() => {
    if (supabase) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura una tantum da localStorage
    commit(normalize(readLocal(STORAGE_KEY)));
    setLoadedFor("locale");
  }, [commit]);

  // Cambio utente: carica i suoi dati (copia locale subito, poi quella sul server)
  useEffect(() => {
    if (!supabase) return;
    if (!uid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reazione al cambio di utente (sistema esterno)
      setLoadedFor(null);
      setState(DEFAULT_STATE);
      stateRef.current = DEFAULT_STATE;
      baseRef.current = null;
      uidRef.current = null;
      return;
    }
    let cancelled = false;
    uidRef.current = uid;
    const cached = readCopy(uid);
    commit(cached?.state ?? DEFAULT_STATE, cached?.base ?? null);
    if (cached) setLoadedFor(uid);
    (async () => {
      const before = baseRef.current;
      const { data, error } = await supabase!.from("hub_state").select("state,updated_at").eq("user_id", uid).maybeSingle();
      if (cancelled) return;
      if (error) {
        setSyncStatus("errore");
        if (!cached) {
          commit(normalize(null));
          setLoadedFor(uid);
        }
        return;
      }
      if (data?.state) {
        const remote = data.state as HubState;
        const at = data.updated_at as string;
        if (!cached) commit(normalize(remote), { state: normalize(remote), at });
        // se nel frattempo è già arrivata una copia più recente, questa non serve più
        else if (baseRef.current === before) absorb(remote, at);
      } else if (!cached) {
        // Primo accesso: se in questo browser c'erano dati usati senza account, li porta nel nuovo account
        const anon = readLocal(STORAGE_KEY);
        commit({ ...normalize(anon), updatedAt: Date.now() });
        if (anon) localStorage.removeItem(STORAGE_KEY);
      }
      setLoadedFor(uid);
      setSyncStatus("sincronizzato");
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, commit, absorb]);

  const ready = supabase ? !!uid && loadedFor === uid : loadedFor === "locale";

  /** Rilegge dal server e porta qui le modifiche fatte altrove. Falso se la lettura non è riuscita. */
  const pullRemote = useCallback(async (): Promise<boolean> => {
    const client = supabase;
    if (!client || !uid) return false;
    const before = baseRef.current;
    const { data, error } = await client.from("hub_state").select("state,updated_at").eq("user_id", uid).maybeSingle();
    if (error || uidRef.current !== uid) return false;
    // durante la lettura è cambiata la copia di riferimento: quella appena letta può essere già superata
    if (baseRef.current !== before) return true;
    if (!data?.state) commit(stateRef.current, null);
    else if (!before || !sameTime(data.updated_at as string, before.at)) absorb(data.state as HubState, data.updated_at as string);
    return true;
  }, [uid, commit, absorb]);

  /**
   * Salva sul server solo se lì c'è ancora la versione da cui si è partiti: il controllo lo fa il database
   * nella stessa operazione, così due dispositivi che salvano insieme non si cancellano le modifiche a vicenda.
   */
  const save = useCallback(async () => {
    const client = supabase;
    if (!client || !uid || saving.current) return;
    saving.current = true;
    try {
      for (let attempt = 0; attempt < 6; attempt++) {
        const local = stateRef.current;
        const base = baseRef.current;
        if (base && sameContent(local, base.state)) {
          setSyncStatus("sincronizzato");
          return;
        }
        setSyncStatus("salvataggio");
        // ogni versione salvata ha una data sua, anche se gli orologi dei dispositivi non coincidono
        const updatedAt = Math.max(Date.now(), base ? new Date(base.at).getTime() + 1 : 0);
        const toSave: HubState = { ...local, updatedAt };
        const at = new Date(updatedAt).toISOString();
        const row = { state: toSave, updated_at: at };
        const { data, error } = base
          ? await client.from("hub_state").update(row).eq("user_id", uid).eq("updated_at", base.at).select("updated_at")
          : await client.from("hub_state").insert({ user_id: uid, ...row }).select("updated_at");
        if (uidRef.current !== uid) return;
        // il database rifiuta i salvataggi di una versione vecchia dell'hub (scheda aperta da prima di un aggiornamento):
        // si ricarica la pagina, così non si cancellano le modifiche fatte con la versione nuova
        if (error && /versione vecchia/i.test(error.message)) {
          window.location.reload();
          return;
        }
        const conflict = error ? error.code === "23505" : !data?.length;
        if (error && !conflict) break;
        if (conflict) {
          if (!(await pullRemote())) break;
          continue;
        }
        // se intanto è arrivata una copia ancora più nuova, il riferimento resta quella
        const seen = baseRef.current;
        const saved: Base | null = seen !== base && seen && new Date(seen.at).getTime() >= updatedAt ? seen : { state: toSave, at };
        commit(stateRef.current === local ? toSave : stateRef.current, saved);
        writeCopy(uid, stateRef.current, saved);
      }
      setSyncStatus("errore"); // si riprova al prossimo controllo
    } catch {
      setSyncStatus("errore");
    } finally {
      saving.current = false;
    }
  }, [uid, commit, pullRemote]);

  // Aggiornamenti dal vivo: quando un altro dispositivo salva, qui arriva subito la novità.
  // Sul telefono la connessione si ferma con l'app in secondo piano: al ritorno si rilegge.
  useEffect(() => {
    const client = supabase;
    if (!client || !uid || !ready) return;
    let last = 0;
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 3000) return;
      last = Date.now();
      void pullRemote().then((ok) => {
        if (ok) void save(); // ciò che non si era riusciti a salvare
      });
    };
    // chiudendo l'hub o passando a un'altra app si salva subito, senza aspettare: l'altro dispositivo trova già tutto
    const flush = () => {
      if (document.visibilityState !== "hidden" || !baseRef.current || sameContent(stateRef.current, baseRef.current.state)) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      void save();
    };
    const ch = client
      .channel(`stato-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "hub_state", filter: `user_id=eq.${uid}` }, (p) => {
        const row = p.new as { state?: HubState; updated_at?: string } | null;
        const base = baseRef.current;
        if (!row?.updated_at || !row.state || typeof row.state !== "object") void pullRemote();
        // gli avvisi possono arrivare in ritardo: una versione già superata non deve riportare indietro le modifiche
        else if (!base || new Date(row.updated_at).getTime() > new Date(base.at).getTime()) absorb(row.state, row.updated_at);
      })
      .subscribe();
    document.addEventListener("visibilitychange", check);
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("online", check);
    const t = setInterval(check, 60_000);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("online", check);
      void client.removeChannel(ch);
    };
  }, [uid, ready, pullRemote, absorb, save]);

  // Salvataggio: copia nel browser + Supabase per l'utente connesso
  useEffect(() => {
    if (!ready || state.updatedAt === 0) return;
    if (!uid) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        /* spazio esaurito o modalità privata */
      }
      return;
    }
    writeCopy(uid, stateRef.current, baseRef.current);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (baseRef.current && sameContent(stateRef.current, baseRef.current.state)) return; // è la copia del server: niente da salvare
    saveTimer.current = setTimeout(() => void save(), 1200);
  }, [state, ready, uid, save]);

  const update = useCallback(
    (fn: (s: HubState) => HubState) => commit({ ...fn(stateRef.current), updatedAt: Date.now() }),
    [commit],
  );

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
