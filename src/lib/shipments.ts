/** Riconoscimento delle spedizioni nelle email (corriere, numero di tracciamento, stato). Senza servizi esterni. */

export type ShipStatus = "ordinato" | "spedito" | "in-consegna" | "ritiro" | "consegnato" | "problema";

export interface ShipEmail {
  id: string;
  date: string; // ISO
  from: string;
  subject: string;
  text: string; // testo dell'email (senza HTML)
  links: string[];
}

export interface Shipment {
  key: string;
  merchant: string;
  title: string;
  carrier: string | null;
  tracking: string | null;
  trackUrl: string | null;
  status: ShipStatus;
  updated: string; // ISO
  messageId: string;
  history: { date: string; status: ShipStatus; subject: string; messageId: string }[];
  orders: string[];
  manual?: boolean;
  edited?: boolean; // corretta a mano (stato o dati)
}

/**
 * Stato «di oggi»: un pacco in consegna in un giorno passato è quasi certamente arrivato,
 * e le spedizioni ferme da troppo tempo non sono più «in arrivo».
 */
export function effectiveStatus(s: Shipment, now = new Date()): { status: ShipStatus; label: string; old: boolean } {
  const day = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const updated = new Date(s.updated);
  const days = (now.getTime() - updated.getTime()) / 86400000;
  const when = updated.toLocaleDateString("it-IT", { day: "numeric", month: "short", timeZone: "Europe/Rome" });
  if (s.status === "consegnato") return { status: "consegnato", label: "Consegnato", old: true };
  if (s.status === "in-consegna") {
    if (day(updated) === day(now)) return { status: "in-consegna", label: "In consegna oggi", old: false };
    return { status: "consegnato", label: `Probabilmente consegnato (in consegna il ${when})`, old: true };
  }
  if (s.status === "ritiro") return days > 10 ? { status: "consegnato", label: "Probabilmente ritirato", old: true } : { status: "ritiro", label: STATUS_LABEL.ritiro, old: false };
  if (s.status === "spedito") return days > 12 ? { status: "consegnato", label: `Probabilmente consegnato (spedito il ${when})`, old: true } : { status: "spedito", label: `Spedito il ${when}`, old: false };
  if (s.status === "ordinato") return days > 20 ? { status: "consegnato", label: "Ordine vecchio, probabilmente arrivato", old: true } : { status: "ordinato", label: `Ordinato il ${when}`, old: false };
  return { status: "problema", label: STATUS_LABEL.problema, old: days > 14 };
}

export const STATUS_LABEL: Record<ShipStatus, string> = {
  ordinato: "Ordinato",
  spedito: "Spedito",
  "in-consegna": "In consegna oggi",
  ritiro: "Pronto per il ritiro",
  consegnato: "Consegnato",
  problema: "Da controllare",
};
export const STATUS_ORDER: ShipStatus[] = ["ordinato", "spedito", "in-consegna", "ritiro", "consegnato"];

interface Carrier {
  id: string;
  name: string;
  words: RegExp;
  pattern?: RegExp;
  url: (n: string) => string;
  linkHost: RegExp;
}

export const CARRIERS: Carrier[] = [
  { id: "ups", name: "UPS", words: /\bups\b/i, pattern: /\b1Z[0-9A-Z]{16}\b/, url: (n) => `https://www.ups.com/track?loc=it_IT&tracknum=${n}`, linkHost: /ups\.com/i },
  { id: "amazon", name: "Amazon", words: /amazon/i, pattern: /\bTBA\d{9,13}\b/, url: () => "https://www.amazon.it/gp/your-account/order-history", linkHost: /amazon\.[a-z.]+\/(gp\/your-account\/ship-track|progress-tracker)/i },
  { id: "poste", name: "Poste Italiane", words: /poste\s*italiane|poste\.it|postedelivery|crono/i, pattern: /\b[A-Z]{2}\d{9}[A-Z]{2}\b/, url: (n) => `https://www.poste.it/cerca/index.html#/risultati-spedizioni/${n}`, linkHost: /poste\.it/i },
  { id: "sda", name: "SDA", words: /\bsda\b/i, url: (n) => `https://www.sda.it/wps/portal/Servizi_online/dettaglio-spedizione?locale=it&tracing.letteraVettura=${n}`, linkHost: /sda\.it/i },
  { id: "brt", name: "BRT", words: /\bbrt\b|bartolini/i, url: (n) => `https://vas.brt.it/vas/sped_det_show.htm?referer=sped_numspe_par.htm&Nspediz=${n}`, linkHost: /brt\.it/i },
  { id: "gls", name: "GLS", words: /\bgls\b/i, url: (n) => `https://gls-group.com/IT/it/servizi-online/ricerca-spedizioni/?match=${n}`, linkHost: /gls-(italy|group)\.(it|com|eu)/i },
  { id: "dhl", name: "DHL", words: /\bdhl\b/i, pattern: /\bJJD\d{18,20}\b/, url: (n) => `https://www.dhl.com/it-it/home/tracking.html?tracking-id=${n}&submit=1`, linkHost: /dhl\.(com|it|de)/i },
  { id: "fedex", name: "FedEx", words: /fedex/i, url: (n) => `https://www.fedex.com/fedextrack/?trknbr=${n}`, linkHost: /fedex\.com/i },
  { id: "tnt", name: "TNT", words: /\btnt\b/i, url: (n) => `https://www.tnt.it/tracking/Tracking.do?wt=1&consigNos=${n}`, linkHost: /tnt\.(it|com)/i },
  { id: "inpost", name: "InPost", words: /inpost/i, pattern: /\b\d{24}\b/, url: (n) => `https://inpost.it/trova-il-tuo-pacco?number=${n}`, linkHost: /inpost\.(it|pl|eu)/i },
  { id: "nexive", name: "Nexive", words: /nexive/i, url: (n) => `https://www.nexive.it/it/aziende/strumenti/tracking?code=${n}`, linkHost: /nexive\.it/i },
];

export const genericTrackUrl = (n: string) => `https://parcelsapp.com/it/tracking/${encodeURIComponent(n)}`;
export const carrierByName = (name: string | null) => CARRIERS.find((c) => c.name === name) ?? null;
export function trackUrlFor(carrier: string | null, tracking: string) {
  const c = carrierByName(carrier);
  return c ? c.url(tracking) : genericTrackUrl(tracking);
}

const LABELLED = /(?:numero\s+(?:di\s+)?(?:tracciamento|tracking|spedizione)|codice\s+(?:di\s+)?(?:tracciamento|tracking|spedizione)|tracking(?:\s+(?:number|id|code))?|lettera\s+di\s+vettura|ldv|n\.?\s*spedizione|tracking\s*n\.?|sendungsnummer|parcel\s+number)\s*[:#nr.°]*\s*([A-Z0-9][A-Z0-9-]{7,32})/i;

/** Stato dall'oggetto dell'email (affidabile); dal testo solo frasi molto precise. */
export function statusFromSubject(subject: string): ShipStatus | null {
  const t = subject.toLowerCase();
  if (/mancata consegna|tentativo di consegna|consegna non riuscita|in giacenza|delivery (attempt|exception)|problema con (la tua )?(spedizione|consegna)|non siamo riusciti a consegnare/.test(t)) return "problema";
  if (/^(delivered|consegnato|consegnata|entregado|zugestellt)\b|\b(è stat[oa] consegnat[oa]|consegnat[oa]|has been delivered|was delivered|delivered)\b/.test(t)) return "consegnato";
  if (/pronto per il ritiro|disponibile per il ritiro|ready for pick ?up|da ritirare|ritira il tuo pacco/.test(t)) return "ritiro";
  if (/out for delivery|in consegna|arriving today|arriva oggi|in arrivo oggi|consegna prevista (per )?oggi|sarà consegnato oggi/.test(t)) return "in-consegna";
  if (/^(dispatched|shipped|spedito|spedita)\b|\b(dispatched|shipped|è stat[oa] spedit[oa]|spedit[oa]|in transito|è in viaggio|è partito|in arrivo|on (its|the) way|arriving)\b/.test(t)) return "spedito";
  if (/^(ordered|ordinato)\b|\b(ordine (confermato|ricevuto)|conferma (dell'|d'|del tuo )?ordine|order (confirmed|confirmation|received)|thanks for your order|grazie per (il tuo )?ordine)\b/.test(t)) return "ordinato";
  return null;
}

export function detectStatus(subject: string, text: string): ShipStatus {
  const fromSubject = statusFromSubject(subject);
  if (fromSubject) return fromSubject;
  const s = text.slice(0, 600).toLowerCase();
  if (/(è stato|è stata|has been) (consegnat[oa]|delivered)/.test(s)) return "consegnato";
  if (/(è stato|è stata|has been) (spedit[oa]|dispatched|shipped)|affidato al corriere/.test(s)) return "spedito";
  return "ordinato";
}

function detectCarrier(e: ShipEmail): Carrier | null {
  const linkHit = CARRIERS.find((c) => c.id !== "amazon" && e.links.some((l) => c.linkHost.test(l)));
  if (linkHit) return linkHit;
  const all = `${e.from}\n${e.subject}\n${e.text}`;
  return CARRIERS.find((c) => c.id !== "amazon" && c.words.test(all)) ?? (/amazon/i.test(e.from) ? CARRIERS.find((c) => c.id === "amazon")! : null);
}

function detectTracking(e: ShipEmail, carrier: Carrier | null): string | null {
  const all = `${e.subject}\n${e.text}`;
  const lab = LABELLED.exec(all);
  if (lab && /\d{4,}/.test(lab[1])) return lab[1].replace(/-+$/, "");
  for (const c of carrier ? [carrier, ...CARRIERS] : CARRIERS) {
    const m = c.pattern?.exec(all);
    if (m) return m[0];
  }
  // numero nei link di tracciamento del corriere
  for (const l of e.links) {
    if (!CARRIERS.some((c) => c.linkHost.test(l))) continue;
    const m = /[?&](?:tracknum|trknbr|tracking-id|number|match|Nspediz|consigNos|code|tracking|id)=([A-Z0-9]{8,32})/i.exec(l);
    if (m) return m[1];
  }
  return null;
}

const ORDER = /(?:ordine|order)\s*(?:n\.?|nr\.?|numero|#|no\.?)?\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{5,24})/i;

export function merchantOf(from: string) {
  const name = from.replace(/<.*>/, "").replace(/"/g, "").trim();
  const domain = /@([\w.-]+)/.exec(from)?.[1]?.split(".").slice(-2, -1)[0] ?? "";
  const clean = name.replace(/\b(no-?reply|noreply|notifiche|notifications?|info|ordini|orders|spedizioni|shipment|tracking)\b/gi, "").replace(/[|·-]\s*$/, "").trim();
  return clean || (domain ? domain[0].toUpperCase() + domain.slice(1) : "Negozio");
}

const PROMO = /di nuovo disponibil|back in stock|tornat[oi] disponibil|newsletter|sconto|sconti|offert|coupon|codice promo|\d+\s?%|saldi|black friday|cyber monday|promo|novit[aà]|ti potrebbe(ro)? piacere|potrebbe interessarti|wishlist|lista dei desideri|preferiti|recensi|review|valuta (il|la|i|le|la tua)|feedback|sondaggio|survey|scopri|ispira|deal|sale\b|build a|idee regalo|nuovi arrivi|new arrivals|abbonati|iscriviti|carrello|cart\b|reminder|ti aspetta|price drop|prezzo (sceso|ribassato)|rimborso|refund|reso\b|return/i;

/** Un'email è una notizia di spedizione? Serve un oggetto chiaro o un numero di tracciamento: niente pubblicità. */
export function isShippingEmail(e: ShipEmail, hasTracking = false) {
  if (PROMO.test(e.subject)) return false;
  return statusFromSubject(e.subject) !== null || /spedizion|pacco|parcel|package|tracking|tracciament/i.test(e.subject) || hasTracking;
}

/** Oggetto ripulito: «Dispatched: 'Scarpe…'» → «Scarpe…». */
export function cleanTitle(subject: string) {
  return subject
    .replace(/^(re|fwd?|i):\s*/i, "")
    .replace(/^(ordered|dispatched|shipped|delivered|out for delivery|arriving today|ordinato|spedito|spedita|consegnato|consegnata|in consegna)\s*:\s*/i, "")
    .replace(/^["'‘“]|["'’”]$/g, "")
    .trim()
    .slice(0, 140);
}

/** Raggruppa le email per spedizione, tenendo lo stato più recente. */
export function buildShipments(emails: ShipEmail[]): Shipment[] {
  const map = new Map<string, Shipment>();
  for (const e of [...emails].sort((a, b) => a.date.localeCompare(b.date))) {
    if (PROMO.test(e.subject)) continue;
    const carrier = detectCarrier(e);
    const tracking = detectTracking(e, carrier);
    if (!isShippingEmail(e, !!tracking)) continue;
    const merchant = merchantOf(e.from);
    const order = ORDER.exec(`${e.subject}\n${e.text}`)?.[1];
    const status = detectStatus(e.subject, e.text);
    const title = cleanTitle(e.subject);
    const key = tracking ? `t:${tracking}` : order ? `o:${merchant}:${order}` : `i:${merchant}:${title.toLowerCase()}`;
    // email dello stesso pacco senza tracciamento: stesso ordine o stesso articolo nell'oggetto (es. Amazon «Ordered:» / «Dispatched:»)
    const existing =
      map.get(key) ??
      [...map.values()].find((s) => s.merchant === merchant && ((order && (s.key.endsWith(`:${order}`) || s.orders.includes(order))) || s.title.toLowerCase() === title.toLowerCase()));
    const link = e.links.find((l) => CARRIERS.some((c) => c.linkHost.test(l))) ?? null;
    const entry = { date: e.date, status, subject: e.subject, messageId: e.id };
    if (existing) {
      existing.history.push(entry);
      if (order && !existing.orders.includes(order)) existing.orders.push(order);
      // lo stato non torna indietro (un «ordinato» arrivato dopo non annulla «spedito»)
      if (status === "problema" || existing.status === "problema" || STATUS_ORDER.indexOf(status) >= STATUS_ORDER.indexOf(existing.status)) existing.status = status;
      existing.updated = e.date;
      existing.messageId = e.id;
      existing.carrier ??= carrier?.name ?? null;
      if (!existing.tracking && tracking) existing.tracking = tracking;
      existing.trackUrl = link ?? existing.trackUrl ?? (existing.tracking ? trackUrlFor(existing.carrier, existing.tracking) : null);
      continue;
    }
    map.set(key, {
      key,
      merchant,
      title,
      orders: order ? [order] : [],
      carrier: carrier?.name ?? null,
      tracking,
      trackUrl: link ?? (tracking ? trackUrlFor(carrier?.name ?? null, tracking) : null),
      status,
      updated: e.date,
      messageId: e.id,
      history: [entry],
    });
  }
  return [...map.values()].sort((a, b) => b.updated.localeCompare(a.updated));
}

/** Testo semplice da HTML (per cercare numeri e parole chiave). */
export function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&[a-z]+;/gi, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function extractLinks(html: string) {
  return [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1].replace(/&amp;/g, "&")).filter((l) => /^https?:/i.test(l)).slice(0, 200);
}

/**
 * Tutte le spedizioni da mostrare: quelle aggiunte a mano, quelle trovate nelle email
 * e le correzioni fatte a mano (che vincono su quanto letto nelle email), senza quelle nascoste.
 */
export function mergeShipments(parcels: import("./types").ParcelsData, fromEmail: Shipment[]): Shipment[] {
  const manual: Shipment[] = parcels.manual.map((m) => ({
    key: m.key,
    merchant: "Aggiunta a mano",
    title: m.title || "Spedizione",
    carrier: m.carrier,
    tracking: m.tracking,
    trackUrl: trackUrlFor(m.carrier, m.tracking),
    status: "spedito",
    updated: m.added,
    messageId: "",
    history: [],
    orders: [],
    manual: true,
  }));
  const hidden = new Set(parcels.hidden);
  const edits = parcels.edits ?? {};
  return [...manual, ...fromEmail.filter((s) => !manual.some((m) => m.tracking && m.tracking === s.tracking))]
    .filter((s) => !hidden.has(s.key))
    .map((s) => {
      const e = edits[s.key];
      if (!e) return s;
      const carrier = e.carrier !== undefined ? e.carrier : s.carrier;
      const tracking = e.tracking !== undefined ? e.tracking || null : s.tracking;
      const changedTrack = e.carrier !== undefined || e.tracking !== undefined;
      return {
        ...s,
        title: e.title ?? s.title,
        merchant: e.merchant ?? s.merchant,
        carrier,
        tracking,
        trackUrl: changedTrack ? (tracking ? trackUrlFor(carrier, tracking) : null) : s.trackUrl,
        // uno stato scelto a mano vale finché le email non portano qualcosa di più recente
        ...(e.status && e.statusAt && e.statusAt >= s.updated ? { status: e.status, updated: e.statusAt } : {}),
        edited: true,
      };
    });
}

/**
 * «Ritirato» / «Arrivato» dalle Notifiche: il pacco risulta consegnato anche in Spedizioni (correzione a mano,
 * come dal menu della spedizione) e l'avviso sparisce.
 */
export function markParcelReceived(nKey: string, key: string) {
  return (s: import("./types").HubState): import("./types").HubState => ({
    ...s,
    parcels: { ...s.parcels, edits: { ...(s.parcels.edits ?? {}), [key]: { ...(s.parcels.edits ?? {})[key], status: "consegnato", statusAt: new Date().toISOString() } } },
    notifications: { ...s.notifications, dismissed: [...s.notifications.dismissed, nKey].slice(-2000) },
  });
}
