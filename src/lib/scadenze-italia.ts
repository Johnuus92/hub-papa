import type { Deadline, DeadlineCategory, HubState, Repeat } from "./types";

/**
 * Scadenze generali italiane inserite dall'hub. Sono annuali; le date sono quelle abituali
 * e possono spostarsi di qualche giorno (festivi, proroghe): la nota lo ricorda.
 * Aumentare PRESET_VERSION quando si aggiunge una voce, così arriva anche a chi usa già l'hub.
 */
export const PRESET_VERSION = 1;

interface Preset {
  id: string;
  title: string;
  kind: Deadline["kind"];
  category: DeadlineCategory;
  date: string; // prossima occorrenza
  opens?: string;
  repeat: Repeat;
  remindDays: number;
  note: string;
}

const VERIFY = "Date abituali: verifica ogni anno su agenziaentrate.gov.it.";

export const PRESETS: Preset[] = [
  {
    id: "imu-saldo", title: "IMU: saldo", kind: "pagamento", category: "fisco", date: "2026-12-16", repeat: "annuale", remindDays: 7,
    note: "Solo per immobili diversi dall'abitazione principale. Con F24.",
  },
  {
    id: "isee", title: "Rinnovo ISEE", kind: "promemoria", category: "fisco", date: "2027-02-28", opens: "2027-01-01", repeat: "annuale", remindDays: 14,
    note: "L'ISEE scade il 31 dicembre: si rinnova da gennaio, gratis sul sito INPS o al CAF. Serve per bonus e agevolazioni.",
  },
  {
    id: "cu", title: "Certificazione Unica disponibile", kind: "promemoria", category: "fisco", date: "2027-03-16", repeat: "annuale", remindDays: 0,
    note: "La CU di pensione o lavoro si scarica dal sito INPS o la manda il datore di lavoro.",
  },
  {
    id: "730", title: "Dichiarazione 730", kind: "promemoria", category: "fisco", date: "2027-09-30", opens: "2027-05-14", repeat: "annuale", remindDays: 14,
    note: `Precompilata consultabile da fine aprile, invio da metà maggio al 30 settembre. ${VERIFY}`,
  },
  {
    id: "imu-acconto", title: "IMU: acconto", kind: "pagamento", category: "fisco", date: "2027-06-16", repeat: "annuale", remindDays: 7,
    note: "Solo per immobili diversi dall'abitazione principale. Con F24.",
  },
  {
    id: "irpef-giugno", title: "Saldo e 1° acconto IRPEF", kind: "pagamento", category: "fisco", date: "2027-06-30", repeat: "annuale", remindDays: 7,
    note: `Solo per chi presenta il modello Redditi (con il 730 le trattiene la pensione o lo stipendio). ${VERIFY}`,
  },
  {
    id: "redditi", title: "Modello Redditi: invio", kind: "promemoria", category: "fisco", date: "2027-10-31", opens: "2027-05-20", repeat: "annuale", remindDays: 14,
    note: `Solo se non si usa il 730. Se il 31 ottobre è festivo, slitta al primo giorno lavorativo. ${VERIFY}`,
  },
  {
    id: "irpef-novembre", title: "2° acconto IRPEF", kind: "pagamento", category: "fisco", date: "2027-11-30", repeat: "annuale", remindDays: 7,
    note: "Solo per chi presenta il modello Redditi e ha imposta da versare.",
  },
];

/** Modelli per inserire a mano le scadenze personali, già impostati con le cadenze tipiche. */
export const TEMPLATES: { id: string; label: string; title: string; kind: Deadline["kind"]; category: DeadlineCategory; repeat: Repeat; remindDays: number; note: string; bill?: "luce" | "gas" }[] = [
  { id: "tari", label: "TARI (rifiuti)", title: "TARI", kind: "pagamento", category: "casa", repeat: "annuale", remindDays: 7, note: "Le rate e le date le decide il Comune: guarda l'avviso di pagamento." },
  { id: "condominio", label: "Condominio", title: "Rata condominio", kind: "pagamento", category: "casa", repeat: "trimestrale", remindDays: 7, note: "" },
  { id: "luce", label: "Bolletta luce", title: "Bolletta luce", kind: "pagamento", category: "bollette", repeat: "bimestrale", remindDays: 3, note: "", bill: "luce" },
  { id: "gas", label: "Bolletta gas", title: "Bolletta gas", kind: "pagamento", category: "bollette", repeat: "bimestrale", remindDays: 3, note: "", bill: "gas" },
  { id: "acqua", label: "Bolletta acqua", title: "Bolletta acqua", kind: "pagamento", category: "bollette", repeat: "quadrimestrale", remindDays: 3, note: "" },
  { id: "internet", label: "Internet e telefono", title: "Internet e telefono", kind: "pagamento", category: "bollette", repeat: "mensile", remindDays: 3, note: "" },
  { id: "affitto", label: "Affitto", title: "Affitto", kind: "pagamento", category: "casa", repeat: "mensile", remindDays: 3, note: "" },
  { id: "assicurazione-casa", label: "Assicurazione casa", title: "Assicurazione casa", kind: "pagamento", category: "casa", repeat: "annuale", remindDays: 30, note: "Un mese prima conviene chiedere altri preventivi." },
  { id: "rc-auto", label: "Assicurazione auto", title: "Assicurazione auto (RC)", kind: "pagamento", category: "auto", repeat: "annuale", remindDays: 30, note: "Un mese prima conviene chiedere altri preventivi." },
  { id: "bollo", label: "Bollo auto", title: "Bollo auto", kind: "pagamento", category: "auto", repeat: "annuale", remindDays: 14, note: "Si paga entro l'ultimo giorno del mese successivo alla scadenza." },
  { id: "revisione", label: "Revisione auto", title: "Revisione auto", kind: "promemoria", category: "auto", repeat: "biennale", remindDays: 30, note: "" },
  { id: "patente", label: "Rinnovo patente", title: "Rinnovo patente", kind: "promemoria", category: "auto", repeat: "no", remindDays: 30, note: "" },
  { id: "caldaia", label: "Manutenzione caldaia", title: "Controllo caldaia", kind: "promemoria", category: "casa", repeat: "annuale", remindDays: 14, note: "" },
  { id: "visita", label: "Visita medica", title: "Visita medica", kind: "promemoria", category: "salute", repeat: "no", remindDays: 1, note: "" },
];

export const CATEGORY_LABEL: Record<DeadlineCategory, string> = {
  fisco: "Fisco", casa: "Casa", bollette: "Bollette", auto: "Auto", salute: "Salute", altro: "Altro",
};

/** Aggiunge le scadenze generali nuove (una volta sola, rispettando quelle tolte dall'utente). */
export function ensurePresets(state: HubState): HubState {
  const n = state.notifications;
  if ((n.presetVersion ?? 0) >= PRESET_VERSION) return state;
  const have = new Set(n.deadlines.map((d) => d.preset).filter(Boolean));
  const removed = new Set(n.presetsRemoved ?? []);
  const add: Deadline[] = PRESETS.filter((p) => !have.has(p.id) && !removed.has(p.id)).map((p) => ({
    id: `preset-${p.id}`,
    title: p.title,
    kind: p.kind,
    amount: null,
    date: p.date,
    time: "",
    repeat: p.repeat,
    remindDays: p.remindDays,
    note: p.note,
    done: [],
    category: p.category,
    preset: p.id,
    ...(p.opens ? { opens: p.opens } : {}),
  }));
  return { ...state, notifications: { ...n, deadlines: [...n.deadlines, ...add], presetVersion: PRESET_VERSION } };
}

/** Le scadenze generali tolte, per poterle rimettere. */
export const removedPresets = (state: HubState) => PRESETS.filter((p) => (state.notifications.presetsRemoved ?? []).includes(p.id));

export function restorePreset(state: HubState, id: string): HubState {
  const n = state.notifications;
  return { ...ensurePresets({ ...state, notifications: { ...n, presetsRemoved: n.presetsRemoved.filter((x) => x !== id), presetVersion: 0 } }) };
}

/** Attiva o disattiva una scadenza generale (dalle impostazioni). */
export function togglePreset(state: HubState, id: string, on: boolean): HubState {
  const n = state.notifications;
  if (on) return restorePreset(state, id);
  return {
    ...state,
    notifications: {
      ...n,
      deadlines: n.deadlines.filter((d) => d.preset !== id),
      presetsRemoved: [...new Set([...n.presetsRemoved, id])],
    },
  };
}
