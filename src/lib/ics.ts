/** Generazione e lettura di calendari iCalendar (.ics), senza dipendenze. */

export interface IcsEvent {
  uid: string;
  title: string;
  start: string; // YYYY-MM-DD oppure ISO con ora
  end: string | null;
  allDay: boolean;
  description?: string;
  location?: string;
  extra?: string[]; // righe aggiuntive dentro il VEVENT (es. X-HUB-SIG)
}

/** Fuso orario di Roma, richiesto dai server CalDAV (iCloud) quando gli orari usano TZID. */
const VTIMEZONE_ROME = [
  "BEGIN:VTIMEZONE", "TZID:Europe/Rome",
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "END:VTIMEZONE",
];

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  out.push(rest);
  return out.join("\r\n");
}

const ymd = (iso: string) => iso.slice(0, 10).replace(/-/g, "");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function buildIcs(name: string, events: IcsEvent[], opts: { caldav?: boolean } = {}): string {
  // per CalDAV: una risorsa per evento, senza METHOD e con il fuso orario incluso
  const lines = opts.caldav
    ? ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hub personale//IT", "CALSCALE:GREGORIAN", ...VTIMEZONE_ROME]
    : [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Hub personale//IT",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        `X-WR-CALNAME:${esc(name)}`,
        "X-WR-TIMEZONE:Europe/Rome",
        "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
        "X-PUBLISHED-TTL:PT1H",
      ];
  const now = stamp(new Date());
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${now}`);
    if (e.allDay) {
      const next = new Date((e.end && e.end.slice(0, 10) > e.start.slice(0, 10) ? e.end.slice(0, 10) : e.start.slice(0, 10)) + "T12:00:00Z");
      next.setUTCDate(next.getUTCDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${ymd(e.start)}`, `DTEND;VALUE=DATE:${ymd(next.toISOString())}`);
    } else {
      const [d, t] = e.start.split("T");
      const start = `${ymd(d)}T${t.replace(/:/g, "").slice(0, 4)}00`;
      lines.push(`DTSTART;TZID=Europe/Rome:${start}`);
      const pad = (n: number) => String(n).padStart(2, "0");
      if (e.end && e.end.includes("T") && e.end > e.start) {
        const [ed, et] = e.end.split("T");
        lines.push(`DTEND;TZID=Europe/Rome:${ymd(ed)}T${et.replace(/:/g, "").slice(0, 4)}00`);
      } else {
        const endDate = new Date(`${d}T${t.slice(0, 5)}:00`);
        endDate.setMinutes(endDate.getMinutes() + 30);
        lines.push(`DTEND;TZID=Europe/Rome:${ymd(d)}T${pad(endDate.getHours())}${pad(endDate.getMinutes())}00`);
      }
    }
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.extra) lines.push(...e.extra);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/* ---------------- Lettura ---------------- */

function unfold(text: string) {
  return text.replace(/\r?\n[ \t]/g, "");
}

function unesc(s: string) {
  return s.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\;/g, ";").replace(/\\\\/g, "\\");
}

/** Converte un valore DTSTART/DTEND in ISO. Le ore UTC (Z) diventano ISO UTC; le altre restano locali. */
function parseDt(value: string, params: string): { iso: string; allDay: boolean } {
  if (/VALUE=DATE(?!-)/i.test(params) || /^\d{8}$/.test(value)) {
    return { iso: `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`, allDay: true };
  }
  const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return { iso: value, allDay: false };
  const base = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  return { iso: m[7] ? base + "Z" : base, allDay: false };
}

interface Raw {
  uid: string;
  title: string;
  start: { iso: string; allDay: boolean };
  end: { iso: string; allDay: boolean } | null;
  rrule: string | null;
  exdates: Set<string>;
  location?: string;
  description?: string;
  recurrenceId?: string;
}

/** Fine dell'evento nello stesso formato dell'inizio: UTC se l'inizio è UTC, altrimenti ora locale senza fuso. */
function endIso(t: number, startIso: string) {
  const d = new Date(t);
  if (startIso.endsWith("Z") || !startIso.includes("T")) return d.toISOString();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Legge un .ics ed espande le ricorrenze semplici (DAILY/WEEKLY/MONTHLY/YEARLY con INTERVAL, COUNT, UNTIL) nell'intervallo dato. */
export function parseIcs(text: string, from: Date, to: Date): IcsEvent[] {
  const lines = unfold(text).split(/\r?\n/);
  const raws: Raw[] = [];
  let cur: Partial<Raw> | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") cur = { exdates: new Set() };
    else if (line === "END:VEVENT") {
      if (cur?.start) raws.push({ uid: cur.uid ?? Math.random().toString(36), title: cur.title ?? "(senza titolo)", end: null, rrule: null, ...cur } as Raw);
      cur = null;
    } else if (cur) {
      const idx = line.indexOf(":");
      if (idx < 0) continue;
      const left = line.slice(0, idx);
      const value = line.slice(idx + 1);
      const [name, ...p] = left.split(";");
      const params = p.join(";");
      switch (name.toUpperCase()) {
        case "UID": cur.uid = value; break;
        case "SUMMARY": cur.title = unesc(value); break;
        case "LOCATION": cur.location = unesc(value); break;
        case "DESCRIPTION": cur.description = unesc(value).slice(0, 500); break;
        case "DTSTART": cur.start = parseDt(value, params); break;
        case "DTEND": cur.end = parseDt(value, params); break;
        case "RRULE": cur.rrule = value; break;
        case "RECURRENCE-ID": cur.recurrenceId = parseDt(value, params).iso; break;
        case "EXDATE": value.split(",").forEach((v) => cur!.exdates!.add(parseDt(v, params).iso.slice(0, 10))); break;
      }
    }
  }

  const out: IcsEvent[] = [];
  const fromT = from.getTime();
  const toT = to.getTime();
  const overrides = new Set(raws.filter((r) => r.recurrenceId).map((r) => `${r.uid}|${r.recurrenceId!.slice(0, 10)}`));

  for (const r of raws) {
    const durMs = r.end ? new Date(r.end.iso).getTime() - new Date(r.start.iso).getTime() : 0;
    const push = (startIso: string) => {
      const t = new Date(startIso).getTime();
      if (t > toT || t + Math.max(durMs, 0) < fromT) return;
      out.push({
        uid: `${r.uid}|${startIso}`,
        title: r.title,
        start: startIso,
        end: r.end ? endIso(t + durMs, startIso) : null,
        allDay: r.start.allDay,
        location: r.location,
        description: r.description,
      });
    };
    if (!r.rrule || r.recurrenceId) {
      push(r.start.iso);
      continue;
    }
    const rule = Object.fromEntries(r.rrule.split(";").map((kv) => kv.split("=") as [string, string]));
    const freq = rule.FREQ;
    const interval = Number(rule.INTERVAL ?? 1);
    const count = rule.COUNT ? Number(rule.COUNT) : Infinity;
    const until = rule.UNTIL ? new Date(parseDt(rule.UNTIL, "").iso).getTime() : Infinity;
    const byDay = rule.BYDAY && freq === "WEEKLY" ? rule.BYDAY.split(",").map((d) => ["SU", "MO", "TU", "WE", "TH", "FR", "SA"].indexOf(d.slice(-2))) : null;
    const start = new Date(r.start.iso);
    let n = 0;
    for (let i = 0; i < 3000 && n < count; i++) {
      const base = new Date(start);
      if (freq === "DAILY") base.setDate(start.getDate() + i * interval);
      else if (freq === "WEEKLY") base.setDate(start.getDate() + i * 7 * interval);
      else if (freq === "MONTHLY") base.setMonth(start.getMonth() + i * interval);
      else if (freq === "YEARLY") base.setFullYear(start.getFullYear() + i * interval);
      else break;
      const days = byDay ? byDay.map((wd) => { const d = new Date(base); d.setDate(base.getDate() - base.getDay() + wd); return d; }).filter((d) => d >= start) : [base];
      let stop = false;
      for (const d of days) {
        if (d.getTime() > until || n >= count) { stop = true; break; }
        n++;
        if (d.getTime() > toT) { stop = true; break; }
        const iso = r.start.allDay
          ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
          : r.start.iso.endsWith("Z") ? d.toISOString() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}${r.start.iso.slice(10)}`;
        if (r.exdates.has(iso.slice(0, 10)) || overrides.has(`${r.uid}|${iso.slice(0, 10)}`)) continue;
        push(iso);
      }
      if (stop) break;
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
