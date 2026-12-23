/**
 * Interpreta ciò che si scrive nella barra «Cerca o crea» (Ctrl+K):
 * «evento cena da Luca venerdì dalle 20 alle 23 in via Roma 5, Milano @Anna»
 * → tipo, titolo pulito, data/ora di inizio e fine, luogo, importo, persone,
 * più i pezzi di testo riconosciuti (per evidenziarli mentre si scrive).
 */

export type QuickKind = "attivita" | "evento" | "nota" | "spesa" | "entrata" | "risparmio" | "pagamento" | "compra" | "ferie" | "permesso";
export type SegType = "comando" | "data" | "ora" | "fine" | "persona" | "importo" | "luogo";
export interface Seg {
  start: number;
  end: number;
  type: SegType;
}
export interface Person {
  user_id: string;
  name: string;
}
export interface Quick {
  kind: QuickKind | null;
  title: string;
  date: string | null;
  time: string;
  endDate: string | null;
  endTime: string;
  place: string;
  amount: number | null;
  people: Person[];
  /** «@…» scritto ma non ancora completato: serve per suggerire le persone. */
  mention: { start: number; text: string } | null;
  segs: Seg[];
}

const COMMANDS: [RegExp, QuickKind][] = [
  [/^(nuova\s+)?(attivit[a]|task|da\s+fare|fare)\s/, "attivita"],
  [/^(nuovo\s+)?(evento|appuntamento|promemoria|ricordami(\s+di)?)\s/, "evento"],
  [/^(nuova\s+)?nota\s/, "nota"],
  [/^(compra(re)?|lista(\s+(della\s+)?spesa)?|da\s+comprare)\s/, "compra"],
  [/^(nuova\s+)?spesa\s/, "spesa"],
  [/^(nuova\s+)?entrata\s/, "entrata"],
  [/^(nuovo\s+)?(risparmio|risparmi|investimento)\s/, "risparmio"],
  [/^(nuova\s+)?(scadenza|pagamento|bolletta)\s/, "pagamento"],
  [/^(giorn[oi]\s+di\s+)?ferie(\s|$)/, "ferie"],
  [/^permesso(\s|$)/, "permesso"],
];

const WEEKDAYS = ["domenica", "lunedi", "martedi", "mercoledi", "giovedi", "venerdi", "sabato"];
const WD_SHORT = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const MONTH_RE = "(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)\\.?";
const WD_RE = "(domenica|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|dom|lun|mar|mer|gio|ven|sab)";

const B = "(?<=^|[\\s\\u0001,;(])"; // inizio parola
const E = "(?=$|[\\s\\u0001,;.!?)])"; // fine parola

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const pad = (n: number) => String(n).padStart(2, "0");

/** Minuscolo e senza accenti, carattere per carattere: stessa lunghezza del testo originale. */
function fold(s: string): string {
  let out = "";
  for (const ch of s.split("")) out += (ch.normalize("NFD")[0] ?? ch).toLowerCase()[0] ?? ch;
  return out;
}

interface DateHit {
  index: number;
  length: number;
  date: string;
}

/** Tutte le forme di data riconosciute; `pre` è un prefisso facoltativo («dal», «il», «al», «fino al»…). */
function datePatterns(pre: string): { re: RegExp; resolve: (m: RegExpExecArray, base: Date) => Date | null }[] {
  const day = 86400000;
  const p = `${B}${pre}`;
  return [
    { re: new RegExp(`${p}(oggi|stasera|stamattina|stamani|stanotte)${E}`), resolve: (_m, b) => b },
    { re: new RegExp(`${p}(?:l'altro\\s?ieri|altroieri)${E}`), resolve: (_m, b) => new Date(b.getTime() - 2 * day) },
    { re: new RegExp(`${p}ieri${E}`), resolve: (_m, b) => new Date(b.getTime() - day) },
    { re: new RegExp(`${p}dopodomani${E}`), resolve: (_m, b) => new Date(b.getTime() + 2 * day) },
    // «entro fine mese», «a fine mese»: l'ultimo giorno del mese
    { re: new RegExp(`${p}(?:a\\s|la\\s)?fine\\s(?:del\\s)?mese${E}`), resolve: (_m, b) => new Date(b.getFullYear(), b.getMonth() + 1, 0, 12) },
    // «fine settimana», «nel weekend»: il prossimo sabato
    { re: new RegExp(`${p}(?:nel\\s|questo\\s|il\\s)?(?:fine\\ssettimana|weekend)${E}`), resolve: (_m, b) => new Date(b.getTime() + (((6 - b.getDay() + 7) % 7) || 7) * day) },
    { re: new RegExp(`${p}domani(?:\\s(?:mattina|pomeriggio|sera))?${E}`), resolve: (_m, b) => new Date(b.getTime() + day) },
    {
      re: new RegExp(`${p}(?:tra|fra)\\s(\\d{1,3}|un|una|due|tre)\\s(giorni|giorno|settimane|settimana|mesi|mese)${E}`),
      resolve: (m, b) => {
        const n = { un: 1, una: 1, due: 2, tre: 3 }[m[1] as "un"] ?? Number(m[1]);
        if (m[2].startsWith("mes")) return new Date(b.getFullYear(), b.getMonth() + n, b.getDate(), 12);
        return new Date(b.getTime() + n * (m[2].startsWith("settiman") ? 7 : 1) * day);
      },
    },
    { re: new RegExp(`${p}(?:la\\s)?settimana\\sprossima${E}|${p}(?:la\\s)?prossima\\ssettimana${E}`), resolve: (_m, b) => new Date(b.getTime() + (((8 - b.getDay()) % 7) || 7) * day) },
    {
      re: new RegExp(`${p}(?:il\\s)?(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](\\d{2,4}))?${E}`),
      resolve: (m, b) => {
        const mo = Number(m[2]);
        if (mo < 1 || mo > 12 || Number(m[1]) < 1 || Number(m[1]) > 31) return null;
        const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : b.getFullYear();
        let d = new Date(y, mo - 1, Number(m[1]), 12);
        if (!m[3] && d < b) d = new Date(y + 1, mo - 1, Number(m[1]), 12);
        return d;
      },
    },
    {
      re: new RegExp(`${p}(?:${WD_RE}\\s)?(?:il\\s|l')?(\\d{1,2})\\s${MONTH_RE}(?:\\s(\\d{4}))?${E}`),
      resolve: (m, b) => {
        const mi = MONTHS.findIndex((x) => x.startsWith(m[3]));
        if (mi < 0 || Number(m[2]) < 1 || Number(m[2]) > 31) return null;
        const y = m[4] ? Number(m[4]) : b.getFullYear();
        let d = new Date(y, mi, Number(m[2]), 12);
        if (!m[4] && d < b) d = new Date(y + 1, mi, Number(m[2]), 12);
        return d;
      },
    },
    {
      // «lunedì», «lunedì prossimo», «il prossimo lunedì», «lunedì 14»
      re: new RegExp(`${p}(?:il\\s|la\\s)?(?:prossim[oa]\\s)?${WD_RE}(?:\\sprossim[oa])?(?:\\s(\\d{1,2}))?${E}`),
      resolve: (m, b) => {
        const wd = WEEKDAYS.findIndex((x) => x === m[1]) >= 0 ? WEEKDAYS.indexOf(m[1]) : WD_SHORT.indexOf(m[1]);
        if (wd < 0) return null;
        if (m[2]) {
          // giorno del mese esplicito: il primo con quel numero da oggi in poi
          const n = Number(m[2]);
          for (let i = 0; i < 3; i++) {
            const d = new Date(b.getFullYear(), b.getMonth() + i, n, 12);
            if (d >= b && d.getDate() === n) return d;
          }
          return null;
        }
        return new Date(b.getTime() + (((wd - b.getDay() + 7) % 7) || 7) * day);
      },
    },
    {
      // «il 15» (giorno del mese corrente o del prossimo)
      re: new RegExp(`${p}(?:il|l')\\s?(\\d{1,2})${E}(?!\\s?[:.]\\d)`),
      resolve: (m, b) => {
        const n = Number(m[1]);
        if (n < 1 || n > 31) return null;
        let d = new Date(b.getFullYear(), b.getMonth(), n, 12);
        if (d < b) d = new Date(b.getFullYear(), b.getMonth() + 1, n, 12);
        return d.getDate() === n ? d : null;
      },
    },
  ];
}

function findDate(low: string, pre: string, base: Date, from = 0): DateHit | null {
  let best: DateHit | null = null;
  for (const { re, resolve } of datePatterns(pre)) {
    const g = new RegExp(re.source, "g");
    g.lastIndex = from;
    let m: RegExpExecArray | null;
    while ((m = g.exec(low))) {
      const d = resolve(m, base);
      if (d && (!best || m.index < best.index || (m.index === best.index && m[0].length > best.length))) best = { index: m.index, length: m[0].length, date: iso(d) };
      if (m[0].length === 0) g.lastIndex++;
      break;
    }
  }
  return best;
}

const TIME = "(\\d{1,2})(?:[:.](\\d{2})|\\s(?:e\\s)?(mezza|mezzo|un\\squarto|quarto|trenta|quindici))?";
function hm(h: string, m?: string, extra?: string): string | null {
  const H = Number(h);
  let M = m ? Number(m) : 0;
  if (extra) M = /mezz|trenta/.test(extra) ? 30 : 15;
  if (H > 23 || M > 59) return null;
  return `${pad(H)}:${pad(M)}`;
}
function addMinutes(t: string, mins: number): string {
  const [h, m] = t.split(":").map(Number);
  const x = Math.min(h * 60 + m + mins, 23 * 60 + 59);
  return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`;
}

/** Interpreta il testo. `profiles` = utenti dell'hub taggabili con @nome. */
export function parseQuick(input: string, profiles: Person[] = [], now = new Date()): Quick {
  const segs: Seg[] = [];
  let low = fold(input);
  const mask = (start: number, end: number, type: SegType) => {
    // non evidenzia gli spazi ai bordi
    while (start < end && /\s/.test(input[start])) start++;
    while (end > start && /\s/.test(input[end - 1])) end--;
    if (end <= start) return;
    segs.push({ start, end, type });
    low = low.slice(0, start) + "\u0001".repeat(end - start) + low.slice(end);
  };
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);

  // 1. tipo («attività», «evento», «compra»…) all'inizio
  let kind: QuickKind | null = null;
  const lead = /^\s*/.exec(low)![0].length;
  for (const [re, k] of COMMANDS) {
    const m = re.exec(low.slice(lead));
    if (m) {
      kind = k;
      mask(lead, lead + m[0].length, "comando");
      break;
    }
  }

  // 2. persone: @nome (basta l'inizio del nome)
  const people: Person[] = [];
  let mention: Quick["mention"] = null;
  const matches = (n: string) => (n ? profiles.filter((x) => fold(x.name).split(/\s+/).some((w) => w.startsWith(n))) : []);
  for (const m of input.matchAll(/@([\p{L}'-]*)/gu)) {
    const n = fold(m[1]);
    const found = matches(n);
    const typing = m.index + m[0].length === input.length; // nome ancora in scrittura: si suggeriscono le persone
    if (typing) {
      mention = { start: m.index, text: m[1] };
      if (found.length === 1 && !people.includes(found[0])) people.push(found[0]);
      mask(m.index, m.index + m[0].length, "persona");
    } else if (found[0]) {
      if (!people.includes(found[0])) people.push(found[0]);
      mask(m.index, m.index + m[0].length, "persona");
    }
  }

  const noDates = kind === "nota" || kind === "compra";

  // 3. importo (solo per i movimenti)
  let amount: number | null = null;
  if (kind === "spesa" || kind === "entrata" || kind === "risparmio" || kind === "pagamento") {
    const m = new RegExp(`${B}(?:€\\s?)?(\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,(\\d{1,2}))?\\s?(?:€|euro)?${E}`).exec(low);
    if (m && !/[:/]/.test(low[m.index + m[0].length] ?? "")) {
      amount = Number(m[1].replace(/\./g, "") + (m[2] ? "." + m[2] : ""));
      mask(m.index, m.index + m[0].length, "importo");
    }
  }

  let date: string | null = null;
  let endDate: string | null = null;
  let time = "";
  let endTime = "";

  if (!noDates) {
    // 4. orari: «dalle 10 alle 12», «10:00-12:30», «alle 10 e mezza», «per 2 ore», «fino alle 18»
    let m: RegExpExecArray | null;
    if ((m = new RegExp(`${B}(?:dalle|dall'|dalle\\sore)\\s?${TIME}\\s(?:alle|all'|a)\\s?${TIME}${E}`).exec(low)) ||
        (m = new RegExp(`${B}(?:ore\\s|h\\s?)?(\\d{1,2})[:.](\\d{2})()\\s?[-–]\\s?(\\d{1,2})(?:[:.](\\d{2}))?()${E}`).exec(low)) ||
        (m = new RegExp(`${B}(?:ore|h|dalle)\\s?(\\d{1,2})(?:[:.](\\d{2}))?()\\s?[-–]\\s?(\\d{1,2})(?:[:.](\\d{2}))?()${E}`).exec(low))) {
      const a = hm(m[1], m[2], m[3]);
      const b = hm(m[4], m[5], m[6]);
      if (a && b) {
        time = a;
        endTime = b;
        mask(m.index, m.index + m[0].length, "ora");
      }
    }
    if (!time && ((m = new RegExp(`${B}(?:alle|all'|ore|h|verso\\sle)\\s?${TIME}${E}`).exec(low)) || (m = new RegExp(`${B}(\\d{1,2})[:.](\\d{2})()${E}`).exec(low)))) {
      const a = hm(m[1], m[2], m[3]);
      if (a) {
        time = a;
        mask(m.index, m.index + m[0].length, "ora");
      }
    }
    if (!time && (m = new RegExp(`${B}(?:a\\s)?mezzogiorno${E}`).exec(low))) {
      time = "12:00";
      mask(m.index, m.index + m[0].length, "ora");
    }
    if ((m = new RegExp(`${B}fino\\s(?:alle|all')\\s?${TIME}${E}`).exec(low))) {
      const b = hm(m[1], m[2], m[3]);
      if (b) {
        endTime = b;
        mask(m.index, m.index + m[0].length, "fine");
      }
    }
    if (time && !endTime && (m = new RegExp(`${B}per\\s(\\d{1,2}|un'|un|una|mezz'|mezza)\\s?(ore|ora|minuti|min)${E}`).exec(low))) {
      const n = /^(un'?|una)$/.test(m[1]) ? 1 : /^mezz/.test(m[1]) ? 0.5 : Number(m[1]);
      endTime = addMinutes(time, Math.round(n * (m[2].startsWith("or") ? 60 : 1)));
      mask(m.index, m.index + m[0].length, "fine");
    }

    // 5. date: «dal 12 al 15 dicembre», «fino a venerdì», «domani»…
    // «dal 27 al 30 dicembre»
    const range = new RegExp(`${B}dal(?:l')?\\s?(\\d{1,2})\\s(?:al|all'|a)\\s?(\\d{1,2})\\s${MONTH_RE}(?:\\s(\\d{4}))?${E}`).exec(low);
    if (range) {
      const mi = MONTHS.findIndex((x) => x.startsWith(range[3]));
      const y = range[4] ? Number(range[4]) : base.getFullYear();
      let e = new Date(y, mi, Number(range[2]), 12);
      if (!range[4] && e < base) e = new Date(y + 1, mi, Number(range[2]), 12);
      const st = new Date(e.getFullYear(), mi, Number(range[1]), 12);
      if (mi >= 0 && st <= e) {
        date = iso(st);
        endDate = iso(e);
        const cut = range.index + range[0].search(/\s(?:al|all'|a)\s?\d/);
        mask(range.index, cut, "data");
        mask(cut, range.index + range[0].length, "fine");
      }
    }
    // «fino a venerdì», «fino al 15/12»
    const until = endDate ? null : findDate(low, "(?:fino\\sa(?:l|lla|ll')?\\s?|fino\\s)", base);
    if (until) {
      endDate = until.date;
      mask(until.index, until.index + until.length, "fine");
    }
    const start = date ? null : findDate(low, "(?:entro\\s(?:il\\s|la\\s|l')?|dal(?:l')?\\s?|il\\s|di\\s|per\\s|da\\s)?", base);
    if (start) {
      date = start.date;
      mask(start.index, start.index + start.length, "data");
      const end = endDate ? null : findDate(low, "(?:al(?:l')?\\s?|a\\s|[-–]\\s?)", base, start.index);
      if (end) {
        // «dal 12 al 15 dicembre»: il mese sta solo sulla seconda data
        const shortStart = /^(?:dal(?:l')?\s?)?(\d{1,2})$/.exec(fold(input.slice(start.index, start.index + start.length)).trim());
        endDate = end.date;
        if (shortStart && endDate) date = endDate.slice(0, 8) + pad(Number(shortStart[1]));
        mask(end.index, end.index + end.length, "fine");
      }
    }
    // «dal 12 al 15 dicembre»: «dal 12» da solo non è una data riconosciuta, lo gestiamo qui
    if (!date && endDate) {
      const s = new RegExp(`${B}dal(?:l')?\\s?(\\d{1,2})${E}`).exec(low);
      if (s) {
        date = endDate.slice(0, 8) + pad(Number(s[1]));
        mask(s.index, s.index + s[0].length, "data");
      } else date = iso(base);
    }
    if (time && !date) date = iso(base);
    if (endDate && date && endDate < date) endDate = null;
    if (endDate === date) endDate = null;
    if (endTime && time && !endDate && endTime <= time) endTime = "";
  }

  // 6. luogo: «in via Roma 5, Milano», «presso lo studio Bianchi», «luogo: …», «📍 …»
  let place = "";
  if (kind !== "spesa" && kind !== "entrata" && kind !== "risparmio" && kind !== "compra") {
    const m =
      new RegExp(`${B}(?:in\\s|a\\s|al\\s|alla\\s|da\\s)?((?:via|viale|v\\.le|piazza|p\\.zza|piazzale|corso|c\\.so|largo|vicolo|strada|lungomare|lungotevere|localita|loc\\.|contrada)\\s[^\\u0001@]+)`).exec(low) ??
      new RegExp(`${B}(?:presso|c/o)\\s([^\\u0001@]+)`).exec(low) ??
      new RegExp(`(?:📍|(?<=^|[\\s\\u0001])(?:luogo|dove|indirizzo):)\\s?([^\\u0001@]+)`).exec(low);
    if (m) {
      const s = m.index + m[0].indexOf(m[1]);
      let e = s + m[1].length;
      while (e > s && /[\s,.;]/.test(input[e - 1])) e--;
      place = input.slice(s, e).trim();
      if (place) mask(m.index, e, "luogo");
    }
  }

  // titolo: il testo senza i pezzi riconosciuti, e senza le parole di collegamento rimaste ai bordi
  let title = "";
  for (let i = 0; i < input.length; i++) title += low[i] === "\u0001" ? " " : input[i];
  title = title.replace(/\s+/g, " ").replace(/\s([,.;:])/g, "$1").trim();
  const edge = /^(?:il|lo|la|alle|all'|ore|a|ad|in|di|da|dal|dalle|per|con|e|,|-|–)\s+|\s+(?:il|lo|la|alle|all'|ore|a|ad|in|di|da|dal|dalle|per|con|e|,|-|–)$/i;
  for (let i = 0; i < 4 && edge.test(title); i++) title = title.replace(edge, "").trim();
  title = title.replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, "");
  if (title) title = title[0].toUpperCase() + title.slice(1);

  segs.sort((a, b) => a.start - b.start);
  return { kind, title, date, time, endDate, endTime, place, amount, people, mention, segs };
}

/**
 * Elenco di più cose da fare in un colpo: «comprare il pane; chiamare il commercialista venerdì; bollo entro fine mese».
 * Separatori: punto e virgola, a capo (incollato), oppure virgole. `strong` = è quasi certo un elenco
 * (punto e virgola, a capo, «cose da fare:» oppure almeno tre pezzi separati da virgole).
 */
export function splitMany(input: string): { parts: string[]; strong: boolean } | null {
  let t = input.replace(/\s*\u21b5\s*/g, "; ").trim();
  const head = /^(?:cose\s+da\s+fare|da\s+fare|attivit[aà]|lista|elenco)\s*:\s*/i.exec(t);
  if (head) t = t.slice(head[0].length);
  const semi = /;/.test(t);
  const raw = semi ? t.split(/\s*;\s*/) : t.split(/\s*,\s*(?:e\s+)?/);
  const parts = raw.map((x) => x.trim()).filter((x) => x.length > 1);
  if (parts.length < 2) return null;
  // una virgola dentro un indirizzo («via Roma 5, Milano») non fa un elenco
  if (!semi && /\b(via|viale|piazza|corso|largo|presso)\b/i.test(t) && parts.length < 3) return null;
  return { parts: parts.slice(0, 20), strong: semi || !!head || parts.length >= 3 };
}
