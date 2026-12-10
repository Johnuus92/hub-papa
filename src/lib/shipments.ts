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
  manual?: boolean;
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

export function detectStatus(subject: string, text: string): ShipStatus {
  const s = `${subject}\n${text.slice(0, 1500)}`.toLowerCase();
  const subj = subject.toLowerCase();
  const test = (re: RegExp) => re.test(subj) || re.test(s);
  if (test(/mancata consegna|tentativo di consegna|non (è stato possibile|siamo riusciti) (consegnare|a consegnare)|giacenza|problema con la (tua )?spedizione|delivery (attempt|exception)|ritardo nella consegna/)) return "problema";
  if (/consegnat[oai]\b|è stato consegnato|delivered|zugestellt/.test(subj)) return "consegnato";
  if (test(/in consegna oggi|arriva oggi|out for delivery|in consegna|in arrivo oggi|consegna prevista oggi/)) return "in-consegna";
  if (test(/pronto per il ritiro|disponibile per il ritiro|ritiralo|punto di ritiro|locker|ready for pickup/)) return "ritiro";
  if (/consegnat[oai]\b|delivered/.test(s.slice(0, 400))) return "consegnato";
  if (test(/spedit[oai]|è partito|è in viaggio|in transito|shipped|on its way|affidato al corriere|in viaggio|dispatched/)) return "spedito";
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

/** Un'email è una notizia di spedizione? (evita newsletter e pubblicità) */
export function isShippingEmail(e: ShipEmail) {
  const s = `${e.subject} ${e.text.slice(0, 2000)}`.toLowerCase();
  const strong = /spedizion|spedit|tracciament|tracking|in consegna|consegnat|corriere|pacco|ritiro|lettera di vettura|shipped|delivered|out for delivery|parcel/.test(s);
  const promo = /newsletter|offerta|sconto del|black friday|saldi|annulla l'iscrizione.*offert/.test(e.subject.toLowerCase());
  return strong && !promo;
}

/** Raggruppa le email per spedizione, tenendo lo stato più recente. */
export function buildShipments(emails: ShipEmail[]): Shipment[] {
  const map = new Map<string, Shipment>();
  for (const e of [...emails].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!isShippingEmail(e)) continue;
    const carrier = detectCarrier(e);
    const tracking = detectTracking(e, carrier);
    const merchant = merchantOf(e.from);
    const order = ORDER.exec(`${e.subject}\n${e.text}`)?.[1];
    const status = detectStatus(e.subject, e.text);
    const key = tracking ? `t:${tracking}` : order ? `o:${merchant}:${order}` : `m:${e.id}`;
    // un'email senza tracciamento ma con lo stesso ordine si unisce alla spedizione già trovata
    const existing = map.get(key) ?? (order ? [...map.values()].find((s) => s.key.endsWith(`:${order}`) || s.history.some((h) => h.subject.includes(order))) : undefined);
    const link = e.links.find((l) => (carrier ?? CARRIERS[1]).linkHost.test(l)) ?? null;
    const entry = { date: e.date, status, subject: e.subject, messageId: e.id };
    if (existing) {
      existing.history.push(entry);
      if (STATUS_ORDER.indexOf(status) >= STATUS_ORDER.indexOf(existing.status) || status === "problema" || existing.status === "problema") existing.status = status;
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
      title: e.subject.replace(/^(re|fwd?):\s*/i, "").slice(0, 140),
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
