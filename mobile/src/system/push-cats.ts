/** Le notifiche push che si possono spuntare (usate sia dall'app sia dal server che le spedisce). */
export const PUSH_CATS = [
  { id: "eventi", label: "Eventi e promemoria", hint: "Il giorno dell'avviso e 15 minuti prima di quelli con orario" },
  { id: "attivita", label: "Attività con avviso", hint: "All'ora scelta nell'attività" },
  { id: "casa", label: "Scadenze di casa e fisco", hint: "Bollette, tasse, revisioni…" },
  { id: "soldi", label: "Cedole e movimenti previsti", hint: "Dal portafoglio e dal budget" },
  { id: "feste", label: "Festività", hint: "Quando scelto in Scadenze e festività" },
  { id: "partite", label: "Partite delle squadre preferite", hint: "30 minuti prima" },
  { id: "live", label: "Partite seguite in diretta", hint: "Inizio, gol e risultato finale" },
  { id: "chat", label: "Messaggi in chat" },
  { id: "spesa", label: "Lista della spesa", hint: "Quando qualcun altro aggiunge qualcosa" },
  { id: "scacchi", label: "Scacchi", hint: "Sfide, il tuo turno e fine partita" },
  { id: "media", label: "Nuovi video e podcast", hint: "Dai canali e dai podcast che segui" },
] as const;

export type PushCat = (typeof PUSH_CATS)[number]["id"];

export interface PushPrefs {
  off?: PushCat[]; // categorie spente (tutte accese di partenza)
  hour?: number; // ora degli avvisi del giorno (predefinita 8)
}

export const DEFAULT_HOUR = 8;
export const wants = (p: PushPrefs | null | undefined, c: PushCat) => !(p?.off ?? []).includes(c);
