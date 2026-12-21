/**
 * Temi dell'hub: palette complete (cornice, pannelli, testo, colori dei grafici) controllate per la leggibilità:
 * testo ≥ 7:1 sullo sfondo, testo secondario ≥ 4,5:1, colore principale ≥ 4,5:1 col suo testo (WCAG AA/AAA).
 * Ogni tema è chiaro o scuro: così widget esterni (TradingView…) e stili «scuri» restano coerenti.
 */
import type { Theme } from "./types";

export interface Skin { id: string; label: string; hint: string; mode: Theme; vars: Record<string, string> }

/** I due temi di sempre (nessuna variabile: valgono i colori del foglio di stile). */
export const BASE_SKINS: Skin[] = [
  { id: "chiaro", label: "Chiaro", hint: "Il tema originale, chiaro", mode: "chiaro", vars: { frame: "#131315", background: "#fbfaf8", surface: "#f3f2ef", primary: "#16a34a", accent: "#f04a24", foreground: "#18181b" } },
  { id: "scuro", label: "Scuro", hint: "Il tema originale, scuro", mode: "scuro", vars: { frame: "#0b0b0c", background: "#17171a", surface: "#222226", primary: "#1fa855", accent: "#ff5a36", foreground: "#f2f2f4" } },
];

export const SKINS: Skin[] = [
  { id: "carta", label: "Carta", hint: "Caldo e riposante, come un foglio", mode: "chiaro", vars: {"frame": "#2b2620", "frame-fg": "#f3ede2", "frame-muted": "#b8ad9c", "frame-hover": "#3a332b", "frame-line": "#40382f", "background": "#fbf7ef", "surface": "#f3ecdf", "field": "#fffdf8", "foreground": "#2a241c", "muted": "#6e6455", "line": "#e4d9c6", "hover": "#ece3d3", "primary": "#8a5a14", "primary-fg": "#ffffff", "accent": "#c2410c", "series-1": "#2f6db3", "series-2": "#c2410c", "series-3": "#2f8a62", "critical": "#b42318"} },
  { id: "salvia", label: "Salvia", hint: "Verde tenue e naturale", mode: "chiaro", vars: {"frame": "#1d2a23", "frame-fg": "#e9f1ec", "frame-muted": "#a3b8ab", "frame-hover": "#28382f", "frame-line": "#2d3e34", "background": "#f6f9f6", "surface": "#ebf2ec", "field": "#ffffff", "foreground": "#17241c", "muted": "#5b6b61", "line": "#d5e2d8", "hover": "#e0ebe2", "primary": "#2f7a4f", "primary-fg": "#ffffff", "accent": "#c2410c", "series-1": "#2563a8", "series-2": "#d0602a", "series-3": "#2f7a4f", "critical": "#b42318"} },
  { id: "oceano", label: "Oceano", hint: "Azzurro fresco e pulito", mode: "chiaro", vars: {"frame": "#0f2133", "frame-fg": "#e7f0f8", "frame-muted": "#9fb4c8", "frame-hover": "#1a3047", "frame-line": "#1f3650", "background": "#f5f9fc", "surface": "#e9f1f8", "field": "#ffffff", "foreground": "#0f1d2a", "muted": "#56677a", "line": "#d3e1ee", "hover": "#dde9f4", "primary": "#1d63b8", "primary-fg": "#ffffff", "accent": "#d9480f", "series-1": "#1d63b8", "series-2": "#e8590c", "series-3": "#0f8a6a", "critical": "#c0262d"} },
  { id: "lavanda", label: "Lavanda", hint: "Viola delicato", mode: "chiaro", vars: {"frame": "#241f36", "frame-fg": "#efecf8", "frame-muted": "#b1aacb", "frame-hover": "#322b4a", "frame-line": "#383050", "background": "#faf9fd", "surface": "#f0edf8", "field": "#ffffff", "foreground": "#1e1a2e", "muted": "#655f7a", "line": "#e0dbef", "hover": "#e8e3f4", "primary": "#6741c4", "primary-fg": "#ffffff", "accent": "#c2255c", "series-1": "#3b5bdb", "series-2": "#e8590c", "series-3": "#0c8a6e", "critical": "#c0262d"} },
  { id: "pesca", label: "Pesca", hint: "Rosato caldo", mode: "chiaro", vars: {"frame": "#33201b", "frame-fg": "#f8ece7", "frame-muted": "#c9aaa0", "frame-hover": "#432b25", "frame-line": "#4a312a", "background": "#fdf8f5", "surface": "#f8ece5", "field": "#ffffff", "foreground": "#2c1b16", "muted": "#75605a", "line": "#efdcd2", "hover": "#f3e2d9", "primary": "#b8461f", "primary-fg": "#ffffff", "accent": "#a61e4d", "series-1": "#2f6db3", "series-2": "#b8461f", "series-3": "#2b8a5e", "critical": "#b42318"} },
  { id: "notte", label: "Notte blu", hint: "Blu profondo, per la sera", mode: "scuro", vars: {"frame": "#070d18", "frame-fg": "#e6edf7", "frame-muted": "#8d9bb3", "frame-hover": "#142036", "frame-line": "#16233a", "background": "#0e1626", "surface": "#16213a", "field": "#111b30", "foreground": "#eef3fb", "muted": "#9fb0c9", "line": "#26344f", "hover": "#1d2a45", "primary": "#4f9cf5", "primary-fg": "#06111f", "accent": "#d9531e", "series-1": "#4f9cf5", "series-2": "#ff8f4f", "series-3": "#2fc79a", "critical": "#ff6b6b"} },
  { id: "ardesia", label: "Ardesia", hint: "Grigio grafite con tocchi acqua", mode: "scuro", vars: {"frame": "#0d0f12", "frame-fg": "#e9ecef", "frame-muted": "#939aa3", "frame-hover": "#1c2026", "frame-line": "#20242b", "background": "#16191e", "surface": "#1f242b", "field": "#1a1e24", "foreground": "#f0f2f5", "muted": "#a6aeb8", "line": "#2f353e", "hover": "#282d35", "primary": "#5cc8c0", "primary-fg": "#061615", "accent": "#d9531e", "series-1": "#5aa7f0", "series-2": "#ff8f4f", "series-3": "#5cc8c0", "critical": "#ff6b6b"} },
  { id: "bosco", label: "Bosco", hint: "Verde scuro rilassante", mode: "scuro", vars: {"frame": "#08110c", "frame-fg": "#e5f0e8", "frame-muted": "#8ea597", "frame-hover": "#14241b", "frame-line": "#16271d", "background": "#0f1c15", "surface": "#17281e", "field": "#12221a", "foreground": "#ecf5ee", "muted": "#a2b8a9", "line": "#26392d", "hover": "#1e3226", "primary": "#4cc27a", "primary-fg": "#06140c", "accent": "#c25e0f", "series-1": "#5aa7f0", "series-2": "#f2a33a", "series-3": "#4cc27a", "critical": "#ff6b6b"} },
  { id: "vino", label: "Vino", hint: "Bordeaux elegante", mode: "scuro", vars: {"frame": "#140709", "frame-fg": "#f5e8ea", "frame-muted": "#b0959a", "frame-hover": "#261216", "frame-line": "#2a1418", "background": "#1c0f12", "surface": "#28161a", "field": "#221316", "foreground": "#f8eef0", "muted": "#c3a7ad", "line": "#3b2328", "hover": "#331c21", "primary": "#f0779a", "primary-fg": "#1c060c", "accent": "#cf3f66", "series-1": "#6fa8ff", "series-2": "#f5b544", "series-3": "#4cc9a0", "critical": "#ff7070"} },
  { id: "contrasto", label: "Alto contrasto", hint: "Nero e giallo, massima leggibilità", mode: "scuro", vars: {"frame": "#000000", "frame-fg": "#ffffff", "frame-muted": "#d4d4d4", "frame-hover": "#1f1f1f", "frame-line": "#3a3a3a", "background": "#000000", "surface": "#121212", "field": "#0a0a0a", "foreground": "#ffffff", "muted": "#d0d0d0", "line": "#5a5a5a", "hover": "#262626", "primary": "#ffd60a", "primary-fg": "#000000", "accent": "#d13a00", "series-1": "#4dabff", "series-2": "#ffb340", "series-3": "#3ddc84", "critical": "#ff6961"} },
];

export const ALL_SKINS = [...BASE_SKINS, ...SKINS];

const VARS = Object.keys(SKINS[0].vars);

/** Tema attivo: quello scelto, altrimenti il classico chiaro o scuro. */
export const skinOf = (skin: string | undefined, theme: Theme): Skin => SKINS.find((s) => s.id === skin) ?? BASE_SKINS.find((s) => s.id === theme) ?? BASE_SKINS[0];

/** Applica il tema alla pagina. `extra` aggiunge variabili proprie (per esempio il colore di sistema dell'app iPhone). */
export function applySkin(root: HTMLElement, skin: string | undefined, theme: Theme, extra?: (s: Skin) => Record<string, string>) {
  const s = SKINS.find((x) => x.id === skin);
  root.dataset.theme = s ? s.mode : theme;
  root.dataset.skin = s ? s.id : "";
  for (const k of VARS) {
    if (s) root.style.setProperty(`--${k}`, s.vars[k]);
    else root.style.removeProperty(`--${k}`);
  }
  const more = s && extra ? extra(s) : {};
  for (const k of ["--ios-tint"]) {
    if (more[k]) root.style.setProperty(k, more[k]);
    else root.style.removeProperty(k);
  }
}
