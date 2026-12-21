/**
 * Atmosphere: l'unico tema dinamico. Le tinte seguono la fase del giorno (alba, giorno, tramonto, notte),
 * calcolata su alba e tramonto veri della città del meteo, e cambiano appena col tempo che fa.
 *
 * Fonte: Open-Meteo (gratuito, senza chiave, già usato dal riquadro Meteo), chiamato dal browser con
 * la sola città impostata dalla persona (niente geolocalizzazione). Risposta in cache per 30 minuti.
 * Senza città o se Open-Meteo non risponde: alba e tramonto stimati per l'Italia centrale secondo il mese
 * (vedi `estimateSun`) e meteo «non disponibile», che lascia la tinta della fase.
 */
import { mix, tokensFor, type ThemeBase } from "./themes";

export type Phase = "alba" | "giorno" | "tramonto" | "notte";
export type Sky = "sereno" | "nuvoloso" | "pioggia" | "temporale" | "neve" | "nebbia" | "nd";

export const PHASE_LABEL: Record<Phase, string> = { alba: "Alba", giorno: "Giorno", tramonto: "Tramonto", notte: "Notte" };
export const SKY_LABEL: Record<Sky, string> = { sereno: "sereno", nuvoloso: "nuvoloso", pioggia: "pioggia", temporale: "temporale", neve: "neve", nebbia: "nebbia", nd: "meteo non disponibile" };

const MIN = 60_000;

/** Fase del giorno dagli istanti (ms) di alba e tramonto di oggi. */
export function phaseAt(now: number, sunrise: number, sunset: number): Phase {
  if (now >= sunrise - 30 * MIN && now < sunrise + 90 * MIN) return "alba";
  if (now >= sunrise + 90 * MIN && now < sunset - 90 * MIN) return "giorno";
  if (now >= sunset - 90 * MIN && now < sunset + 60 * MIN) return "tramonto";
  return "notte";
}

/** Codice meteo WMO → categoria. */
export function skyOf(code: number | null | undefined): Sky {
  if (code == null || Number.isNaN(code)) return "nd";
  if (code <= 2) return "sereno";
  if (code === 3) return "nuvoloso";
  if (code === 45 || code === 48) return "nebbia";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "neve";
  if (code >= 95) return "temporale";
  if (code >= 51) return "pioggia";
  return "nd";
}

/**
 * Riserva documentata: alba e tramonto medi a 42° N (Italia centrale) per mese, ora locale del dispositivo.
 * Si usa solo se manca la città o Open-Meteo non risponde.
 */
const SUN_EST: [number, number][] = [
  [7.6, 17.0], [7.2, 17.6], [6.5, 18.1], [6.6, 19.7], [6.0, 20.2], [5.6, 20.6],
  [5.8, 20.6], [6.3, 20.1], [6.9, 19.3], [7.4, 18.5], [7.0, 16.9], [7.5, 16.7],
];
export function estimateSun(now: Date) {
  const [r, s] = SUN_EST[now.getMonth()];
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return { sunrise: day + r * 60 * MIN, sunset: day + s * 60 * MIN };
}

/* ——— palette ——— */

/** Tinte di base per fase (dalla specifica: sfondo, superficie, accento). */
const PHASE_BASE: Record<Phase, { bg: string; surface: string; accent: string }> = {
  alba: { bg: "#171A25", surface: "#24283A", accent: "#D6A477" },
  giorno: { bg: "#111B27", surface: "#1B2A3A", accent: "#8CB8D8" },
  tramonto: { bg: "#211923", surface: "#30232D", accent: "#D28B68" },
  notte: { bg: "#0A101C", surface: "#151F30", accent: "#829CC8" },
};

const hsl = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};
const fromHsl = (h: number, s: number, l: number) => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + [r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, "0")).join("");
};
/** Ritocca un colore: saturazione ×s, luminosità +l, avvicinamento a una tinta fredda (0–1). */
const tweak = (hex: string, s: number, l: number, cool = 0) => {
  const [h, sat, lig] = hsl(hex);
  return mix(fromHsl(h, Math.min(1, sat * s), Math.min(0.92, Math.max(0.02, lig + l))), "#7F95B5", cool);
};

/** Tinte complete di Atmosphere per fase e cielo. Il testo resta sempre chiaro e ben leggibile. */
export function atmosphereBase(phase: Phase, sky: Sky): ThemeBase {
  let { bg, surface, accent } = PHASE_BASE[phase];
  switch (sky) {
    case "sereno":
      accent = tweak(accent, 1.05, 0.03);
      break;
    case "nuvoloso":
      accent = tweak(accent, 0.8, -0.02);
      bg = tweak(bg, 0.8, 0);
      surface = tweak(surface, 0.8, 0);
      break;
    case "pioggia":
      accent = tweak(accent, 0.75, 0, 0.25);
      bg = tweak(bg, 0.75, 0, 0.15);
      surface = tweak(surface, 0.75, 0, 0.15);
      break;
    case "temporale":
      accent = tweak(accent, 0.8, -0.03, 0.2);
      bg = tweak(bg, 0.9, -0.02);
      surface = tweak(surface, 0.9, -0.02);
      break;
    case "neve":
      accent = tweak(accent, 0.7, 0.05, 0.3);
      bg = tweak(bg, 0.7, 0.01, 0.15);
      surface = tweak(surface, 0.7, 0.01, 0.15);
      break;
    case "nebbia":
      accent = tweak(accent, 0.6, 0.02);
      bg = tweak(bg, 0.55, 0.01);
      surface = tweak(surface, 0.55, 0.01);
      break;
    case "nd":
      break;
  }
  return {
    bg,
    sidebar: mix(bg, "#000000", 0.28),
    surface,
    elevated: mix(surface, "#FFFFFF", 0.05),
    border: mix(surface, "#FFFFFF", 0.1),
    text: "#F1F3F7",
    text2: mix("#A9B2C0", accent, 0.08),
    accent,
    accentHover: tweak(accent, 1, 0.08),
    success: "#5DB48F",
    warning: "#D8A955",
    danger: "#DE7A7F",
    info: "#7FA9D8",
  };
}

export const atmosphereTokens = (phase: Phase, sky: Sky) => tokensFor(atmosphereBase(phase, sky), "scuro");

/* ——— dati: alba, tramonto e meteo dalla città impostata ——— */

export interface AtmoData {
  at: number; // quando sono stati letti
  lat: number;
  lon: number;
  code: number | null;
  /** alba e tramonto (ms) per i prossimi giorni */
  sun: { sunrise: number; sunset: number }[];
}

const CACHE = "hub:atmo-dati";
const TTL = 30 * MIN;

function readCache(lat: number, lon: number): AtmoData | null {
  try {
    const d = JSON.parse(localStorage.getItem(CACHE) || "null") as AtmoData | null;
    return d && d.lat === lat && d.lon === lon ? d : null;
  } catch {
    return null;
  }
}

/** Legge (o riusa dalla cache, 30 minuti) meteo attuale e alba/tramonto. Mai un errore bloccante: null se non va. */
export async function loadAtmo(city: { lat: number; lon: number } | null, force = false): Promise<AtmoData | null> {
  if (!city) return null;
  const cached = readCache(city.lat, city.lon);
  if (cached && !force && Date.now() - cached.at < TTL) return cached;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=weather_code&daily=sunrise,sunset&timezone=auto&forecast_days=3`);
    if (!r.ok) return cached;
    const j = (await r.json()) as { utc_offset_seconds?: number; current?: { weather_code?: number }; daily?: { sunrise?: string[]; sunset?: string[] } };
    const off = (j.utc_offset_seconds ?? 0) * 1000;
    // orari locali della città («2026-12-21T07:38») → istante assoluto, con l'ora legale già compresa nello scarto
    const abs = (s: string) => Date.parse(`${s}:00Z`) - off;
    const sun = (j.daily?.sunrise ?? []).map((s, i) => ({ sunrise: abs(s), sunset: abs(j.daily!.sunset![i]) })).filter((x) => !Number.isNaN(x.sunrise) && !Number.isNaN(x.sunset));
    const d: AtmoData = { at: Date.now(), lat: city.lat, lon: city.lon, code: j.current?.weather_code ?? null, sun };
    localStorage.setItem(CACHE, JSON.stringify(d));
    return d;
  } catch {
    return cached;
  }
}

/** Fase e cielo adesso. Se il meteo è vecchio di oltre 3 ore si considera non disponibile. */
export function atmoNow(d: AtmoData | null, now = Date.now()): { phase: Phase; sky: Sky; estimated: boolean } {
  const today = new Date(now);
  const real = d?.sun.find((s) => new Date(s.sunrise).toDateString() === today.toDateString());
  const sun = real ?? estimateSun(today);
  const sky = d && now - d.at < 3 * 60 * MIN ? skyOf(d.code) : "nd";
  return { phase: phaseAt(now, sun.sunrise, sun.sunset), sky, estimated: !real };
}
