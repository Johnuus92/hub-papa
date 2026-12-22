/**
 * Sezione Salute: misure, fonti e calcoli comuni a sito, app iPhone e server.
 * Ogni valore è salvato una volta al giorno per misura e fonte (tabella health_samples).
 */

export type HealthSource = "apple" | "android" | "whoop" | "garmin" | "manuale";
export type HealthGroup = "attivita" | "cuore" | "sonno" | "recupero" | "corpo" | "respiro" | "cibo" | "altro";

export interface MetricDef {
  id: string;
  label: string;
  group: HealthGroup;
  /** Unità mostrata (il valore è salvato nell'unità base indicata in «base»). */
  unit: string;
  base?: "s" | "m" | "g";
  /** Come si uniscono più valori dello stesso giorno: somma, media, minimo, massimo o l'ultimo. */
  agg: "sum" | "avg" | "min" | "max" | "last";
  digits?: number;
  /** Più alto è meglio (per il colore della tendenza). */
  better?: "up" | "down";
  hint?: string;
}

export const GROUPS: { id: HealthGroup; label: string; emoji: string }[] = [
  { id: "attivita", label: "Attività", emoji: "🚶" },
  { id: "cuore", label: "Cuore", emoji: "❤️" },
  { id: "sonno", label: "Sonno", emoji: "🌙" },
  { id: "recupero", label: "Recupero e stress", emoji: "🔋" },
  { id: "corpo", label: "Corpo", emoji: "⚖️" },
  { id: "respiro", label: "Respiro e ossigeno", emoji: "🫁" },
  { id: "cibo", label: "Alimentazione", emoji: "🍽️" },
  { id: "altro", label: "Altro", emoji: "➕" },
];

export const METRICS: MetricDef[] = [
  { id: "steps", label: "Passi", group: "attivita", unit: "", agg: "sum", digits: 0, better: "up" },
  { id: "distance", label: "Distanza", group: "attivita", unit: "km", base: "m", agg: "sum", digits: 1, better: "up" },
  { id: "active_kcal", label: "Calorie in movimento", group: "attivita", unit: "kcal", agg: "sum", digits: 0, better: "up" },
  { id: "total_kcal", label: "Calorie totali", group: "attivita", unit: "kcal", agg: "sum", digits: 0 },
  { id: "exercise_min", label: "Minuti di esercizio", group: "attivita", unit: "min", agg: "sum", digits: 0, better: "up" },
  { id: "floors", label: "Piani saliti", group: "attivita", unit: "", agg: "sum", digits: 0, better: "up" },
  { id: "stand_h", label: "Ore in piedi", group: "attivita", unit: "h", agg: "sum", digits: 0, better: "up" },
  { id: "strain", label: "Sforzo", group: "attivita", unit: "/21", agg: "last", digits: 1, hint: "Quanto ha lavorato il corpo nella giornata, da 0 a 21." },

  { id: "resting_hr", label: "Battito a riposo", group: "cuore", unit: "bpm", agg: "min", digits: 0, better: "down" },
  { id: "hr_avg", label: "Battito medio", group: "cuore", unit: "bpm", agg: "avg", digits: 0 },
  { id: "hr_min", label: "Battito minimo", group: "cuore", unit: "bpm", agg: "min", digits: 0 },
  { id: "hr_max", label: "Battito massimo", group: "cuore", unit: "bpm", agg: "max", digits: 0 },
  { id: "walking_hr", label: "Battito camminando", group: "cuore", unit: "bpm", agg: "avg", digits: 0 },
  { id: "hrv", label: "Variabilità del battito (HRV)", group: "cuore", unit: "ms", agg: "avg", digits: 0, better: "up", hint: "Più è alta rispetto al solito, più il corpo è riposato." },
  { id: "bp_sys", label: "Pressione massima", group: "cuore", unit: "mmHg", agg: "avg", digits: 0 },
  { id: "bp_dia", label: "Pressione minima", group: "cuore", unit: "mmHg", agg: "avg", digits: 0 },
  { id: "vo2max", label: "VO₂ max", group: "cuore", unit: "ml/kg/min", agg: "last", digits: 1, better: "up", hint: "La forma fisica aerobica." },

  { id: "sleep", label: "Sonno", group: "sonno", unit: "h", base: "s", agg: "max", digits: 1, better: "up" },
  { id: "sleep_deep", label: "Sonno profondo", group: "sonno", unit: "h", base: "s", agg: "max", digits: 1, better: "up" },
  { id: "sleep_rem", label: "Sonno REM", group: "sonno", unit: "h", base: "s", agg: "max", digits: 1 },
  { id: "sleep_light", label: "Sonno leggero", group: "sonno", unit: "h", base: "s", agg: "max", digits: 1 },
  { id: "sleep_awake", label: "Sveglio nella notte", group: "sonno", unit: "min", base: "s", agg: "max", digits: 0, better: "down" },
  { id: "in_bed", label: "Tempo a letto", group: "sonno", unit: "h", base: "s", agg: "max", digits: 1 },
  { id: "sleep_score", label: "Punteggio sonno", group: "sonno", unit: "%", agg: "last", digits: 0, better: "up" },

  { id: "recovery", label: "Recupero", group: "recupero", unit: "%", agg: "last", digits: 0, better: "up", hint: "Verde sopra 67%, giallo 34-66%, rosso sotto 34%." },
  { id: "body_battery", label: "Body Battery", group: "recupero", unit: "%", agg: "last", digits: 0, better: "up", hint: "L'energia del corpo, da 0 a 100." },
  { id: "stress", label: "Stress medio", group: "recupero", unit: "/100", agg: "avg", digits: 0, better: "down" },
  { id: "mindful_min", label: "Minuti di consapevolezza", group: "recupero", unit: "min", agg: "sum", digits: 0 },

  { id: "weight", label: "Peso", group: "corpo", unit: "kg", agg: "last", digits: 1 },
  { id: "bmi", label: "Indice di massa corporea", group: "corpo", unit: "", agg: "last", digits: 1 },
  { id: "body_fat", label: "Massa grassa", group: "corpo", unit: "%", agg: "last", digits: 1 },
  { id: "lean_mass", label: "Massa magra", group: "corpo", unit: "kg", agg: "last", digits: 1 },
  { id: "body_temp", label: "Temperatura", group: "corpo", unit: "°C", agg: "last", digits: 1 },
  { id: "skin_temp", label: "Temperatura della pelle", group: "corpo", unit: "°C", agg: "last", digits: 1 },
  { id: "glucose", label: "Glicemia", group: "corpo", unit: "mg/dL", agg: "avg", digits: 0 },
  { id: "water", label: "Acqua bevuta", group: "corpo", unit: "L", agg: "sum", digits: 1, better: "up" },

  { id: "spo2", label: "Ossigeno nel sangue", group: "respiro", unit: "%", agg: "avg", digits: 0, better: "up" },
  { id: "resp_rate", label: "Respiri al minuto", group: "respiro", unit: "", agg: "avg", digits: 1 },

  // scritte in Apple Salute / Health Connect dalle app dei pasti (Yazio, Cronometer, …)
  { id: "food_kcal", label: "Calorie mangiate", group: "cibo", unit: "kcal", agg: "sum", digits: 0, hint: "Dall'app con cui registri i pasti (per esempio Yazio)." },
  { id: "kcal_balance", label: "Bilancio calorie", group: "cibo", unit: "kcal", agg: "last", digits: 0, hint: "Calorie mangiate meno calorie bruciate in tutta la giornata: sotto zero vuol dire che ne hai bruciate più di quante ne hai mangiate." },
  { id: "protein", label: "Proteine", group: "cibo", unit: "g", agg: "sum", digits: 0 },
  { id: "carbs", label: "Carboidrati", group: "cibo", unit: "g", agg: "sum", digits: 0 },
  { id: "fat", label: "Grassi", group: "cibo", unit: "g", agg: "sum", digits: 0 },
];

export const METRIC = Object.fromEntries(METRICS.map((m) => [m.id, m])) as Record<string, MetricDef>;

/** Le misure in primo piano nella pagina (se ci sono dati). */
export const HEADLINE = ["steps", "sleep", "resting_hr", "hrv", "recovery", "body_battery", "active_kcal", "food_kcal", "weight", "spo2", "strain"];

export const SOURCES: Record<HealthSource, { label: string; color: string; short: string }> = {
  apple: { label: "Apple Salute", color: "#ff2d55", short: "Apple" },
  android: { label: "Android (Health Connect)", color: "#34a853", short: "Android" },
  whoop: { label: "Whoop", color: "#f59e0b", short: "Whoop" },
  garmin: { label: "Garmin", color: "#0a7bc2", short: "Garmin" },
  manuale: { label: "Inserito a mano", color: "#8e8e93", short: "A mano" },
};

/** Quale fonte preferire quando più dispositivi misurano la stessa cosa (gli specialisti prima). */
const PREFER: Record<HealthGroup, HealthSource[]> = {
  attivita: ["garmin", "apple", "android", "whoop", "manuale"],
  cuore: ["garmin", "whoop", "apple", "android", "manuale"],
  sonno: ["whoop", "garmin", "apple", "android", "manuale"],
  recupero: ["whoop", "garmin", "apple", "android", "manuale"],
  corpo: ["manuale", "garmin", "apple", "android", "whoop"],
  respiro: ["whoop", "garmin", "apple", "android", "manuale"],
  cibo: ["apple", "android", "manuale", "garmin", "whoop"],
  altro: ["manuale", "garmin", "whoop", "apple", "android"],
};

export interface HealthRow {
  source: HealthSource;
  metric: string;
  day: string; // AAAA-MM-GG
  k: string;
  value: number | null;
  at: string | null;
  meta: Record<string, unknown> | null;
}

/** Valore da mostrare (nell'unità della misura) partendo da quello salvato. */
export function display(metric: string, v: number): number {
  const m = METRIC[metric];
  if (!m) return v;
  if (m.base === "s") return m.unit === "min" ? v / 60 : v / 3600;
  if (m.base === "m") return v / 1000;
  return v;
}

export function fmt(metric: string, v: number | null | undefined, withUnit = true): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const m = METRIC[metric];
  const d = display(metric, v);
  if (m?.base === "s" && m.unit === "h") {
    const mins = Math.round(v / 60);
    return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")}′`;
  }
  const s = d.toLocaleString("it-IT", { maximumFractionDigits: m?.digits ?? 1, minimumFractionDigits: 0 });
  return withUnit && m?.unit ? `${s} ${m.unit}` : s;
}

/** Per ogni misura e giorno, il valore della fonte preferita (o di quella scelta dall'utente). */
export function bestByDay(rows: HealthRow[], prefs: Record<string, HealthSource> = {}) {
  const out = new Map<string, Map<string, { value: number; source: HealthSource }>>(); // metric → day → valore
  const bySrc = new Map<string, number[]>(); // metric|day|source → valori
  for (const r of rows) {
    if (r.value == null || !METRIC[r.metric]) continue;
    const key = `${r.metric}|${r.day}|${r.source}`;
    const a = bySrc.get(key);
    if (a) a.push(r.value);
    else bySrc.set(key, [r.value]);
  }
  for (const [key, vals] of bySrc) {
    const [metric, day, source] = key.split("|") as [string, string, HealthSource];
    const m = METRIC[metric];
    const v = combine(m.agg, vals);
    const order = prefs[metric] ? [prefs[metric], ...PREFER[m.group]] : PREFER[m.group];
    let days = out.get(metric);
    if (!days) out.set(metric, (days = new Map()));
    const cur = days.get(day);
    if (!cur || order.indexOf(source) < order.indexOf(cur.source)) days.set(day, { value: v, source });
  }
  // bilancio del giorno: mangiate − bruciate (calorie totali, oppure attive + a riposo non disponibili → si salta)
  const food = out.get("food_kcal");
  const burned = out.get("total_kcal");
  if (food && burned) {
    const bal = new Map<string, { value: number; source: HealthSource }>();
    for (const [day, f] of food) {
      const b = burned.get(day);
      if (b) bal.set(day, { value: f.value - b.value, source: f.source });
    }
    if (bal.size) out.set("kcal_balance", bal);
  }
  return out;
}

function combine(agg: MetricDef["agg"], vals: number[]) {
  if (agg === "sum") return vals.reduce((a, b) => a + b, 0);
  if (agg === "avg") return vals.reduce((a, b) => a + b, 0) / vals.length;
  if (agg === "min") return Math.min(...vals);
  if (agg === "max") return Math.max(...vals);
  return vals[vals.length - 1];
}

/** Giorno locale (Europa/Roma) in formato AAAA-MM-GG. */
export function dayOf(d: Date | string | number, tz = "Europe/Rome"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Media degli ultimi n giorni prima di «day» (per dire se oggi è sopra o sotto il solito). */
export function usual(days: Map<string, { value: number }> | undefined, day: string, n = 14): number | null {
  if (!days) return null;
  const vals: number[] = [];
  for (let i = 1; i <= n; i++) {
    const v = days.get(addDays(day, -i));
    if (v) vals.push(v.value);
  }
  return vals.length >= 3 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

/* ───────────────────────── Comando Rapido di Apple Salute ───────────────────────── */

/**
 * Nomi dei tipi di Apple Salute (in italiano e in inglese, come li scrive il Comando Rapido)
 * e la misura dell'hub in cui finiscono. Le chiavi sono già normalizzate (minuscole, senza accenti).
 */
const APPLE_TYPES: Record<string, string> = {
  passi: "steps", steps: "steps", "step count": "steps", "numero di passi": "steps",
  "distanza camminata + corsa": "distance", "distanza camminata e corsa": "distance", "distanza percorsa a piedi e di corsa": "distance", "walking + running distance": "distance", "walking and running distance": "distance", distanza: "distance",
  "energia attiva": "active_kcal", "calorie attive": "active_kcal", "active energy": "active_kcal", "active energy burned": "active_kcal", "active calories": "active_kcal", "calorie attive bruciate": "active_kcal",
  "energia a riposo": "rest_kcal", "resting energy": "rest_kcal", "resting energy burned": "rest_kcal", "energia basale": "rest_kcal", "basal energy burned": "rest_kcal", "resting calories": "rest_kcal", "calorie a riposo": "rest_kcal",
  "minuti di esercizio": "exercise_min", "minuti di allenamento": "exercise_min", "exercise minutes": "exercise_min", "apple exercise time": "exercise_min", "exercise time": "exercise_min", "tempo di allenamento": "exercise_min",
  "piani saliti": "floors", "rampe di scale salite": "floors", "flights climbed": "floors",
  "ore in piedi": "stand_h", "stand hours": "stand_h", "tempo in piedi": "stand_min", "stand time": "stand_min",
  "frequenza cardiaca a riposo": "resting_hr", "resting heart rate": "resting_hr",
  "frequenza cardiaca": "hr", "heart rate": "hr",
  // statistiche del giorno calcolate dal Comando («Calculate Statistics»): evitano di mandare ogni singola misura
  "heart rate average": "hr_avg", "frequenza cardiaca media": "hr_avg", "battito medio": "hr_avg",
  "heart rate minimum": "hr_min", "frequenza cardiaca minima": "hr_min", "battito minimo": "hr_min",
  "heart rate maximum": "hr_max", "frequenza cardiaca massima": "hr_max", "battito massimo": "hr_max",
  "frequenza cardiaca media camminando": "walking_hr", "media frequenza cardiaca camminando": "walking_hr", "walking heart rate average": "walking_hr", "walking average heart rate": "walking_hr",
  "variabilita della frequenza cardiaca": "hrv", "heart rate variability": "hrv", hrv: "hrv",
  "pressione sistolica": "bp_sys", "pressione sanguigna sistolica": "bp_sys", "blood pressure systolic": "bp_sys", "systolic": "bp_sys", "sistolica": "bp_sys", "systolic blood pressure": "bp_sys",
  "pressione diastolica": "bp_dia", "pressione sanguigna diastolica": "bp_dia", "blood pressure diastolic": "bp_dia", "diastolic": "bp_dia", "diastolica": "bp_dia", "diastolic blood pressure": "bp_dia",
  "vo2 max": "vo2max", "cardio fitness": "vo2max", "fitness cardio": "vo2max", "cardiofitness": "vo2max", "vo₂ max": "vo2max", vo2max: "vo2max", "consumo massimo di ossigeno": "vo2max",
  sonno: "sleep_raw", "analisi del sonno": "sleep_raw", "sleep analysis": "sleep_raw", sleep: "sleep_raw",
  peso: "weight", "body mass": "weight", weight: "weight", "massa corporea": "weight",
  "indice di massa corporea": "bmi", "body mass index": "bmi", bmi: "bmi",
  "percentuale di grasso corporeo": "body_fat", "massa grassa": "body_fat", "body fat percentage": "body_fat",
  "massa magra": "lean_mass", "massa corporea magra": "lean_mass", "lean body mass": "lean_mass",
  "temperatura corporea": "body_temp", "body temperature": "body_temp",
  "temperatura del polso durante il sonno": "skin_temp", "apple sleeping wrist temperature": "skin_temp", "sleeping wrist temperature": "skin_temp", "sleep wrist temperature": "skin_temp",
  glicemia: "glucose", "glucosio nel sangue": "glucose", "blood glucose": "glucose",
  acqua: "water", water: "water", "dietary water": "water",
  "saturazione dell'ossigeno": "spo2", "ossigeno nel sangue": "spo2", "livello di ossigeno nel sangue": "spo2", "oxygen saturation": "spo2", "blood oxygen": "spo2", "blood oxygen saturation": "spo2",
  "frequenza respiratoria": "resp_rate", "respiratory rate": "resp_rate",
  "energia alimentare": "food_kcal", "energia assunta": "food_kcal", "calorie assunte": "food_kcal", "calorie alimentari": "food_kcal", "dietary energy": "food_kcal", "dietary energy consumed": "food_kcal", "dietary calories": "food_kcal",
  proteine: "protein", protein: "protein", "dietary protein": "protein",
  carboidrati: "carbs", "carboidrati totali": "carbs", carbohydrates: "carbs", "dietary carbohydrates": "carbs",
  grassi: "fat", "grassi totali": "fat", "total fat": "fat", "dietary fat total": "fat", "fat total": "fat",
  "minuti di consapevolezza": "mindful_min", "mindful minutes": "mindful_min", "sessioni di consapevolezza": "mindful_min", "mindful session": "mindful_min",
};

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Numero scritto all'italiana o all'inglese («1.234,5», «1,234.5», «7,5»). */
export function parseNum(raw: string, decimal?: "." | ","): number | null {
  let s = raw.replace(/[^\d.,-]/g, "");
  if (!s) return null;
  if (decimal) {
    s = decimal === "." ? s.replace(/,/g, "") : s.replace(/\./g, "").replace(",", ".");
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = /,\d{3}$/.test(s) && !/^-?0,/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Converte unità comuni nell'unità base della misura. */
function toBase(metric: string, v: number, unit: string): number {
  const u = norm(unit);
  if (metric === "distance") return u === "km" ? v * 1000 : u === "mi" ? v * 1609.344 : u === "ft" ? v * 0.3048 : v;
  if (metric === "weight" || metric === "lean_mass") return u === "lb" ? v * 0.45359237 : u === "g" ? v / 1000 : v;
  if (metric === "protein" || metric === "carbs" || metric === "fat") return u === "mg" ? v / 1000 : u === "oz" ? v * 28.3495 : v;
  if (metric === "active_kcal" || metric === "rest_kcal" || metric === "food_kcal") return u === "kj" ? v / 4.184 : u === "cal" ? v : v;
  if (metric === "body_temp" || metric === "skin_temp") return u.includes("f") ? ((v - 32) * 5) / 9 : v;
  if (metric === "glucose") return u.includes("mmol") ? v * 18.016 : v;
  if (metric === "water") return u === "ml" ? v / 1000 : u === "cl" ? v / 100 : u.includes("oz") ? v * 0.0295735 : v;
  if (metric === "spo2" || metric === "body_fat") return v <= 1 ? v * 100 : v;
  return v;
}

/** Stato del sonno di un campione «Sonno» di Apple (italiano o inglese). */
function sleepStage(value: string): "deep" | "rem" | "core" | "awake" | "inbed" | "asleep" | null {
  const v = norm(value);
  if (/profond|deep/.test(v)) return "deep";
  if (/rem/.test(v)) return "rem";
  if (/core|essenzial|leggero|light/.test(v)) return "core";
  if (/svegli|awake/.test(v)) return "awake";
  if (/a letto|nel letto|in bed|inbed/.test(v)) return "inbed";
  if (/dorm|sonno|asleep|unspecified|non specificato/.test(v)) return "asleep";
  return null;
}

export interface IngestRow {
  metric: string;
  day: string;
  k?: string;
  value: number;
  at?: string;
  meta?: Record<string, unknown>;
}

export interface IngestReport {
  lines: number;
  rows: number;
  unknown: string[];
  outOfRange?: string[]; // tipi con valori impossibili (di solito «Raggruppa per» da togliere)
  types: string[];
}

/**
 * Legge le righe mandate dal Comando Rapido: «Tipo|Inizio|Fine|Valore|Unità» (una per campione).
 * Le date sono ISO 8601; somma o media per giorno secondo la misura; il sonno è assegnato al giorno del risveglio.
 */
export function parseAppleLines(text: string, tz = "Europe/Rome"): { rows: IngestRow[]; report: IngestReport } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const unknown = new Set<string>();
  const types = new Set<string>();
  const acc = new Map<string, number[]>(); // metric|day → valori
  const sleep = new Map<string, Record<string, number>>(); // giorno → secondi per stato
  const bp: IngestRow[] = [];
  const outOfRange = new Set<string>();
  const decimal = guessDecimal(lines);
  for (const line of lines.slice(0, 20000)) {
    const [type = "", start = "", end = "", rawValue = "", unit = ""] = line.split("|").map((p) => p.trim());
    const metric = APPLE_TYPES[norm(type)];
    if (!metric) {
      if (type) unknown.add(type.slice(0, 60));
      continue;
    }
    types.add(type.slice(0, 60));
    const s = Date.parse(start);
    const e = Date.parse(end) || s;
    if (!Number.isFinite(s)) continue;
    if (metric === "sleep_raw") {
      const stage = sleepStage(rawValue) ?? sleepStage(unit);
      if (!stage || e <= s) continue;
      const day = dayOf(e, tz);
      const d = sleep.get(day) ?? {};
      d[stage] = (d[stage] ?? 0) + (e - s) / 1000;
      sleep.set(day, d);
      continue;
    }
    const n = parseNum(rawValue, decimal);
    if (n == null) continue;
    const v = toBase(metric, n, unit);
    // «Fill missing» di Comandi manda 0 nei giorni senza misure; fuori scala = raggruppamento sbagliato (somma)
    if (v === 0 && METRIC[metric]?.agg !== "sum") continue;
    const lim = LIMITS[metric];
    if (lim && (v < lim[0] || v > lim[1])) {
      outOfRange.add(type.slice(0, 60));
      continue;
    }
    const day = dayOf(s, tz);
    if (metric === "bp_sys" || metric === "bp_dia") bp.push({ metric, day, k: new Date(s).toISOString(), value: v, at: new Date(s).toISOString() });
    const key = `${metric}|${day}`;
    const a = acc.get(key);
    if (a) a.push(v);
    else acc.set(key, [v]);
  }
  const rows: IngestRow[] = [];
  for (const [key, vals] of acc) {
    const [metric, day] = key.split("|");
    if (metric === "hr") {
      rows.push({ metric: "hr_avg", day, value: combine("avg", vals) }, { metric: "hr_min", day, value: Math.min(...vals) }, { metric: "hr_max", day, value: Math.max(...vals) });
      continue;
    }
    if (metric === "rest_kcal") continue; // serve solo per le calorie totali, qui sotto
    if (metric === "stand_min") {
      if (!acc.has(`stand_h|${day}`)) rows.push({ metric: "stand_h", day, value: Math.round(combine("sum", vals) / 60) });
      continue;
    }
    const m = METRIC[metric];
    if (!m) continue;
    rows.push({ metric, day, value: combine(m.agg, vals) });
    if (metric === "active_kcal") {
      const rest = acc.get(`rest_kcal|${day}`);
      if (rest) rows.push({ metric: "total_kcal", day, value: combine("sum", vals) + combine("sum", rest) });
    }
  }
  for (const [day, st] of sleep) {
    const staged = (st.deep ?? 0) + (st.rem ?? 0) + (st.core ?? 0);
    const asleep = staged > 0 ? staged : st.asleep ?? 0;
    if (asleep > 0) rows.push({ metric: "sleep", day, value: asleep });
    if (st.deep) rows.push({ metric: "sleep_deep", day, value: st.deep });
    if (st.rem) rows.push({ metric: "sleep_rem", day, value: st.rem });
    if (st.core) rows.push({ metric: "sleep_light", day, value: st.core });
    if (st.awake) rows.push({ metric: "sleep_awake", day, value: st.awake });
    if (st.inbed) rows.push({ metric: "in_bed", day, value: st.inbed });
  }
  // le singole misurazioni della pressione restano anche come elenco (k = ora della misura)
  for (const r of bp) rows.push({ ...r, metric: r.metric === "bp_sys" ? "bp_sys_read" : "bp_dia_read" });
  return { rows, report: { lines: lines.length, rows: rows.length, unknown: [...unknown].slice(0, 20), types: [...types].slice(0, 40), ...(outOfRange.size ? { outOfRange: [...outOfRange].slice(0, 20) } : {}) } };
}

/** Valori plausibili (unità base): fuori da qui è quasi sempre un «Raggruppa per» che somma invece di fare la media. */
const LIMITS: Record<string, [number, number]> = {
  hr: [20, 250], hr_avg: [25, 220], hr_min: [20, 200], hr_max: [30, 250], resting_hr: [25, 150], walking_hr: [30, 220], hrv: [1, 300], spo2: [50, 100], resp_rate: [4, 60],
  vo2max: [5, 100], body_temp: [30, 45], skin_temp: [25, 45], weight: [2, 400], bmi: [8, 80], body_fat: [1, 80],
  bp_sys: [50, 260], bp_dia: [25, 180], active_kcal: [0, 15000], rest_kcal: [0, 10000], food_kcal: [0, 20000], protein: [0, 1000], carbs: [0, 2000], fat: [0, 1000], exercise_min: [0, 1440],
};

/**
 * Il Comando scrive i numeri nel formato della lingua dell'iPhone: «1,234.5» in inglese, «1.234,5» in italiano.
 * Guardando tutte le righe insieme si capisce quale dei due (es. «153.054» in inglese è 153 e non 153 mila).
 */
function guessDecimal(lines: string[]): "." | "," | undefined {
  let dot = 0;
  let comma = 0;
  for (const line of lines.slice(0, 5000)) {
    const v = (line.split("|")[3] ?? "").replace(/[^\d.,-]/g, "");
    if (/\.\d{1,2}$|\.\d{4,}$|,\d{3}\./.test(v)) dot++;
    else if (/,\d{1,2}$|,\d{4,}$|\.\d{3},/.test(v)) comma++;
  }
  if (dot > comma) return ".";
  if (comma > dot) return ",";
  return undefined;
}

/** Tipi di Apple Salute che il Comando Rapido deve leggere (guida e istruzioni nella pagina). */
export const APPLE_SHORTCUT_TYPES = [
  { it: "Passi", group: "Giorno" },
  { it: "Distanza camminata + corsa", group: "Giorno" },
  { it: "Energia attiva", group: "Giorno" },
  { it: "Energia a riposo", group: "Giorno" },
  { it: "Minuti di esercizio", group: "Giorno" },
  { it: "Piani saliti", group: "Giorno" },
  { it: "Frequenza cardiaca a riposo", group: "—" },
  { it: "Variabilità della frequenza cardiaca", group: "—" },
  { it: "Frequenza cardiaca media camminando", group: "—" },
  { it: "Sonno", group: "—" },
  { it: "Peso", group: "—" },
  { it: "Pressione sistolica", group: "—" },
  { it: "Pressione diastolica", group: "—" },
  { it: "Saturazione dell'ossigeno", group: "—" },
  { it: "Frequenza respiratoria", group: "—" },
  { it: "VO2 max", group: "—" },
  { it: "Glicemia", group: "—" },
  { it: "Temperatura corporea", group: "—" },
  { it: "Percentuale di grasso corporeo", group: "—" },
  { it: "Acqua", group: "Giorno" },
  { it: "Minuti di consapevolezza", group: "Giorno" },
  { it: "Energia alimentare", group: "Giorno" },
  { it: "Proteine", group: "Giorno" },
  { it: "Carboidrati", group: "Giorno" },
  { it: "Grassi totali", group: "Giorno" },
];
