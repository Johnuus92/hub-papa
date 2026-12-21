/**
 * Temi dell'hub: un unico registro con dieci temi e un unico set di token semantici.
 *
 * - Ogni tema dichiara poche tinte di base (sfondo, barra laterale, superfici, testo, accento, stati);
 *   tutti i token che usano i componenti (`--bg-app`, `--surface-card`, `--text-primary`, `--accent`, `--chart-1`…)
 *   si ricavano qui, nello stesso modo per ogni tema. I componenti non conoscono il nome del tema.
 * - I nove temi statici diventano CSS (`themeCss`, inserito nel <head> dal layout): cambiare tema = cambiare
 *   l'attributo `data-hub-theme` su <html>, senza ricaricare.
 * - Atmosphere è l'unico tema dinamico: le sue tinte arrivano da `src/lib/atmosphere.ts` (fase del giorno + meteo)
 *   e si applicano come variabili in linea su <html>.
 * - Le vecchie preferenze (temi eliminati, «chiaro»/«scuro» classici) diventano Obsidian.
 */
import type { Theme } from "./types";

export const THEME_IDS = ["obsidian", "graphite", "midnight-blue", "slate", "forest", "burgundy", "sandstone", "porcelain", "high-contrast", "atmosphere", "classico", "classico-scuro"] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export const DEFAULT_THEME: ThemeId = "obsidian";

/** Tinte di base di un tema: tutto il resto si ricava. */
export interface ThemeBase {
  bg: string;
  sidebar: string;
  surface: string;
  elevated: string;
  border: string;
  text: string;
  text2: string;
  accent: string;
  accentHover: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  /** Testo della barra laterale, se diversa dal pannello (tema Classico: cornice scura su pannello chiaro). */
  sidebarText?: string;
  sidebarText2?: string;
}

export interface ThemeDef {
  id: ThemeId;
  label: string;
  hint: string;
  mode: Theme;
  dynamic?: boolean;
  /** Per Atmosphere: la tinta mostrata nell'anteprima (fase notturna); quella vera arriva da atmosphere.ts. */
  base: ThemeBase;
}

const darkStates = { success: "#4CAF87", warning: "#D6A34A", danger: "#D96B70", info: "#6D9FD6" };

export const THEMES: ThemeDef[] = [
  {
    id: "obsidian",
    label: "Obsidian",
    hint: "Neutro e professionale, per l'uso di tutti i giorni",
    mode: "scuro",
    base: { bg: "#101216", sidebar: "#0B0D10", surface: "#191D23", elevated: "#20252D", border: "#2B313A", text: "#F2F4F7", text2: "#A2AAB5", accent: "#8EA7C7", accentHover: "#A9BEDA", ...darkStates },
  },
  {
    id: "graphite",
    label: "Graphite",
    hint: "Grigio grafite, minimale e sobrio",
    mode: "scuro",
    base: { bg: "#151617", sidebar: "#101112", surface: "#1D1F21", elevated: "#26292C", border: "#35393D", text: "#F1F2F3", text2: "#A6AAAE", accent: "#B8C0C8", accentHover: "#D5DADE", success: "#68A88A", warning: "#C9A15A", danger: "#D47777", info: "#8EA9C4" },
  },
  {
    id: "midnight-blue",
    label: "Midnight Blue",
    hint: "Blu profondo, elegante e analitico",
    mode: "scuro",
    base: { bg: "#0C1420", sidebar: "#09101A", surface: "#142031", elevated: "#1B2A3E", border: "#293B51", text: "#EEF3F8", text2: "#A5B4C5", accent: "#78A9D6", accentHover: "#9BC3E8", success: "#55A889", warning: "#D4A45C", danger: "#D8757C", info: "#78A9D6" },
  },
  {
    id: "slate",
    label: "Slate",
    hint: "Ardesia discreta, da strumento di lavoro",
    mode: "scuro",
    base: { bg: "#171B20", sidebar: "#12161A", surface: "#20262D", elevated: "#29313A", border: "#39434E", text: "#F0F3F6", text2: "#AAB4BE", accent: "#7FA6A0", accentHover: "#9BBDB6", success: "#6AA58A", warning: "#CDA45F", danger: "#D47777", info: "#7C9FBE" },
  },
  {
    id: "forest",
    label: "Forest",
    hint: "Verde bosco profondo, naturale",
    mode: "scuro",
    base: { bg: "#101814", sidebar: "#0B120F", surface: "#19241E", elevated: "#223128", border: "#304237", text: "#EDF3EE", text2: "#A7B7AA", accent: "#83A88A", accentHover: "#A0C2A5", success: "#78B28A", warning: "#C7A363", danger: "#D47777", info: "#83A8B8" },
  },
  {
    id: "burgundy",
    label: "Burgundy",
    hint: "Bordeaux caldo e raffinato",
    mode: "scuro",
    base: { bg: "#1A1417", sidebar: "#130F12", surface: "#251B20", elevated: "#30232A", border: "#45313A", text: "#F5F0F1", text2: "#BBAEB3", accent: "#B77C8D", accentHover: "#D09AAA", success: "#78A58A", warning: "#D0A05E", danger: "#D87980", info: "#8FA8C2" },
  },
  {
    id: "sandstone",
    label: "Sandstone",
    hint: "Chiaro e caldo, come la carta",
    mode: "chiaro",
    base: { bg: "#F2F0EB", sidebar: "#E9E6DF", surface: "#FAF9F6", elevated: "#FFFFFF", border: "#DDD9D0", text: "#242522", text2: "#696B66", accent: "#8A7258", accentHover: "#6F5943", success: "#397B5A", warning: "#A8752D", danger: "#B64E52", info: "#4D779D" },
  },
  {
    id: "porcelain",
    label: "Porcelain",
    hint: "Chiaro, pulito e neutro",
    mode: "chiaro",
    // accento un filo più scuro della specifica (#527DA6): così il testo bianco sui pulsanti supera 4,5:1
    base: { bg: "#F3F5F7", sidebar: "#E9EDF1", surface: "#FFFFFF", elevated: "#FFFFFF", border: "#DCE2E8", text: "#202832", text2: "#65717D", accent: "#4D79A3", accentHover: "#3E678F", success: "#347B60", warning: "#A8752D", danger: "#B64E52", info: "#4D79A3" },
  },
  {
    id: "high-contrast",
    label: "High Contrast",
    hint: "Massima leggibilità, niente decorazioni",
    mode: "scuro",
    base: { bg: "#080A0D", sidebar: "#050608", surface: "#11151A", elevated: "#1A2027", border: "#56616D", text: "#FFFFFF", text2: "#D0D7DE", accent: "#8FC5FF", accentHover: "#B5D9FF", success: "#7FE0AD", warning: "#FFD27A", danger: "#FF8D91", info: "#8FC5FF" },
  },
  {
    id: "atmosphere",
    label: "Atmosphere",
    hint: "Segue il giorno e il meteo della tua città",
    mode: "scuro",
    dynamic: true,
    base: { bg: "#0A101C", sidebar: "#070C16", surface: "#151F30", elevated: "#1C2839", border: "#28344A", text: "#EEF2F8", text2: "#A6B1C2", accent: "#829CC8", accentHover: "#9DB3D8", ...darkStates },
  },
  {
    // richiesti da Pierluigi: i due temi originali dell'hub restano disponibili (fuori dai dieci della specifica)
    id: "classico",
    label: "Classico chiaro",
    hint: "Il tema originale dell'hub: pannello chiaro e cornice scura",
    mode: "chiaro",
    base: { bg: "#FBFAF8", sidebar: "#131315", surface: "#F3F2EF", elevated: "#FFFFFF", border: "#E3E1DC", text: "#18181B", text2: "#66666E", accent: "#15803D", accentHover: "#166534", success: "#15803D", warning: "#B45309", danger: "#C2261D", info: "#2563EB", sidebarText: "#ECECEE", sidebarText2: "#A1A1AA" },
  },
  {
    id: "classico-scuro",
    label: "Classico scuro",
    hint: "Il tema scuro originale dell'hub",
    mode: "scuro",
    base: { bg: "#17171A", sidebar: "#0B0B0C", surface: "#222226", elevated: "#2A2A2F", border: "#303036", text: "#F2F2F4", text2: "#A1A1AA", accent: "#1FA855", accentHover: "#2BC266", success: "#2BB463", warning: "#E0A33A", danger: "#FF6B61", info: "#4C9AF0" },
  },
];

export const isThemeId = (x: unknown): x is ThemeId => typeof x === "string" && (THEME_IDS as readonly string[]).includes(x);
/** Tema valido: un tema eliminato o sconosciuto diventa Obsidian. */
export const themeId = (x: unknown): ThemeId => (isThemeId(x) ? x : DEFAULT_THEME);
export const themeOf = (x: unknown): ThemeDef => THEMES.find((t) => t.id === themeId(x))!;

/* ——— colori ——— */

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};
const toHex = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
/** Mescola `a` con `b`: t = 0 → a, t = 1 → b. */
export const mix = (a: string, b: string, t: number) => {
  const x = rgb(a);
  const y = rgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Rapporto di contrasto WCAG fra due colori. */
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** Aggiusta `fg` verso `toward` finché arriva al contrasto richiesto su `bg`. */
const ensure = (fg: string, bg: string, ratio: number, toward: string) => {
  let c = fg;
  for (let i = 1; i <= 20 && contrast(c, bg) < ratio; i++) c = mix(fg, toward, i * 0.05);
  return c;
};

/* Colori dei grafici: otto tinte in ordine fisso (mai ciclico), la stessa serie in versione per sfondi scuri e chiari.
   Palette di riferimento già verificata per daltonismo e contrasto (validate_palette: luminosità, croma, ΔE). */
const CHART_DARK = ["#338CED", "#E76624", "#00A888", "#D28E05", "#E24D8B", "#0AAC23", "#9887EF", "#EB6263"];
const CHART_LIGHT = ["#257DE0", "#F47230", "#00B894", "#F2A600", "#EE7FAC", "#008A17", "#6A4CE2", "#EC4647"];

/** Tutti i token semantici di un tema (nomi senza «--»). */
export function tokensFor(b: ThemeBase, mode: Theme): Record<string, string> {
  const dark = mode === "scuro";
  const ink = b.text;
  const inverse = dark ? b.bg : "#FFFFFF";
  const t: Record<string, string> = {
    // superfici
    "bg-app": b.bg,
    "bg-sidebar": b.sidebar,
    "bg-header": b.sidebar,
    "surface-card": b.surface,
    "surface-card-hover": mix(b.surface, ink, dark ? 0.05 : 0.035),
    "surface-elevated": b.elevated,
    "surface-input": dark ? mix(b.bg, b.surface, 0.55) : b.elevated,
    "surface-selected": mix(b.surface, b.accent, dark ? 0.16 : 0.1),
    // testi
    "text-primary": ink,
    "text-secondary": b.text2,
    "text-muted": ensure(mix(b.text2, b.surface, 0.18), b.surface, 4.5, ink),
    "text-inverse": inverse,
    "text-link": ensure(dark ? b.accentHover : b.accentHover, b.surface, 4.5, ink),
    // bordi
    "border-subtle": mix(b.border, b.surface, 0.45),
    "border-default": b.border,
    "border-strong": ensure(mix(b.border, b.text2, 0.4), b.surface, 3, b.text2),
    divider: mix(b.border, b.surface, 0.3),
    // accento
    accent: b.accent,
    "accent-hover": b.accentHover,
    "accent-pressed": dark ? mix(b.accent, b.bg, 0.15) : mix(b.accentHover, ink, 0.2),
    "accent-soft": mix(b.surface, b.accent, dark ? 0.18 : 0.12),
    "accent-text": ensure(dark ? b.accent : b.accentHover, b.surface, 4.5, ink),
    "focus-ring": dark ? b.accentHover : b.accent,
    // stati
    success: b.success,
    "success-bg": mix(b.surface, b.success, dark ? 0.16 : 0.1),
    warning: b.warning,
    "warning-bg": mix(b.surface, b.warning, dark ? 0.16 : 0.12),
    danger: b.danger,
    "danger-bg": mix(b.surface, b.danger, dark ? 0.16 : 0.1),
    info: b.info,
    "info-bg": mix(b.surface, b.info, dark ? 0.16 : 0.1),
    // grafici
    ...Object.fromEntries((dark ? CHART_DARK : CHART_LIGHT).map((c, i) => [`chart-${i + 1}`, c])),
    "chart-grid": mix(b.border, b.surface, 0.35),
    "chart-axis": b.text2,
    "chart-tooltip-bg": b.elevated,
    "chart-tooltip-text": ink,
    // sovrapposizioni
    "overlay-backdrop": dark ? "rgb(0 0 0 / 0.6)" : "rgb(24 28 34 / 0.38)",
    "shadow-card": dark ? "0 1px 0 rgb(0 0 0 / 0.25)" : "0 1px 2px rgb(16 20 24 / 0.04)",
    "shadow-popover": dark ? "0 16px 40px -12px rgb(0 0 0 / 0.65)" : "0 12px 32px -12px rgb(16 20 24 / 0.18)",
    // elementi specifici
    "sidebar-text": b.sidebarText ?? ink,
    "sidebar-text-muted": ensure(b.sidebarText2 ?? b.text2, b.sidebar, 4.5, b.sidebarText ?? ink),
    "sidebar-active-bg": mix(b.sidebar, b.sidebarText ? "#4ADE80" : b.accent, b.sidebarText ? 0.14 : dark ? 0.16 : 0.13),
    "sidebar-active-text": b.sidebarText ?? ink,
    "sidebar-hover": mix(b.sidebar, b.sidebarText ?? ink, dark || b.sidebarText ? 0.07 : 0.045),
    "calendar-today-bg": b.accent,
    "calendar-event": b.accent,
    "progress-track": mix(b.surface, ink, dark ? 0.12 : 0.09),
    "progress-fill": b.accent,
    "player-progress": b.accent,
    "badge-neutral-bg": mix(b.surface, ink, dark ? 0.1 : 0.07),
    "badge-neutral-text": b.text2,
  };
  return t;
}

/** Token del tema scelto (per Atmosphere: la palette dell'anteprima; quella vera la calcola atmosphere.ts). */
export const themeTokens = (d: ThemeDef) => tokensFor(d.base, d.mode);

const block = (sel: string, tokens: Record<string, string>) => `${sel}{${Object.entries(tokens).map(([k, v]) => `--${k}:${v}`).join(";")}}`;

/**
 * CSS di tutti i temi, generato da questo registro (un solo punto per le palette).
 * `:root` = Obsidian, così anche prima che parta il JavaScript la pagina ha il tema predefinito.
 * Le «isole» sempre scure (pannello del timer, calcolatrice) prendono Obsidian quando il tema è chiaro.
 */
export function themeCss() {
  const out = [block(":root", themeTokens(THEMES[0]))];
  for (const d of THEMES) out.push(block(`html[data-hub-theme="${d.id}"]`, themeTokens(d)));
  out.push(block(`html[data-theme="chiaro"] [data-theme="scuro"]`, themeTokens(THEMES[0])));
  return out.join("\n");
}

export const THEME_KEY = "hub:tema";
export const ATMO_KEY = "hub:atmo";

/**
 * Script da mettere in testa alla pagina: applica il tema salvato su questo dispositivo prima del primo disegno
 * (niente lampo del tema sbagliato). Per Atmosphere riusa le ultime tinte calcolate.
 */
export const THEME_BOOT = `try{var t=localStorage.getItem("${THEME_KEY}")||"${DEFAULT_THEME}";var ok=${JSON.stringify(THEME_IDS)};if(ok.indexOf(t)<0)t="${DEFAULT_THEME}";var m=${JSON.stringify(Object.fromEntries(THEMES.map((d) => [d.id, d.mode])))};var r=document.documentElement;r.setAttribute("data-hub-theme",t);r.setAttribute("data-theme",m[t]);if(t==="atmosphere"){var a=JSON.parse(localStorage.getItem("${ATMO_KEY}")||"null");if(a&&a.tokens)for(var k in a.tokens)r.style.setProperty("--"+k,a.tokens[k]);}}catch(e){}`;

let inlineKeys: string[] = [];

/**
 * Applica il tema a <html>: attributi per i temi statici; per Atmosphere anche le variabili in linea (`dynamic`).
 * Ricorda il tema anche in una chiave piccola, letta dallo script di avvio.
 */
export function applyTheme(root: HTMLElement, id: ThemeId, dynamic?: Record<string, string> | null) {
  const d = themeOf(id);
  root.dataset.hubTheme = d.id;
  root.dataset.theme = d.mode;
  const next = d.dynamic && dynamic ? dynamic : null;
  for (const k of inlineKeys) if (!next || !(k in next)) root.style.removeProperty(`--${k}`);
  if (next) for (const [k, v] of Object.entries(next)) root.style.setProperty(`--${k}`, v);
  inlineKeys = next ? Object.keys(next) : [];
  try {
    localStorage.setItem(THEME_KEY, d.id);
  } catch {}
}

/** Sceglie il tema: aggiorna anche chiaro/scuro, che usano i widget esterni (TradingView…). */
export function pickTheme(id: ThemeId) {
  return <S extends { settings: { theme: Theme; skin?: string } }>(st: S): S => ({ ...st, settings: { ...st.settings, skin: id, theme: themeOf(id).mode } });
}
