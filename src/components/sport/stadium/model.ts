/**
 * Parametri per il modello 3D di uno stadio o palazzetto.
 * Gli impianti più noti hanno una scheda fatta a mano (forma, anelli, copertura, dettagli riconoscibili);
 * per tutti gli altri il modello si costruisce dallo sport e dalla capienza.
 * È una ricostruzione stilizzata, non un rilievo architettonico.
 */

export type Field = "calcio" | "football" | "basket" | "hockey" | "atletica";
export type Roof = "none" | "canopy" | "full" | "dome" | "retractable";

export interface StadiumSpec {
  field: Field;
  track?: boolean; // pista di atletica attorno al campo
  shape: number; // esponente della superellisse: 2 ovale, 4 «catino», 8+ quasi rettangolare
  tiers: { depth: number; rise: number; gap?: number }[]; // anelli dal basso
  roof: Roof;
  roofDepth?: number; // metri di copertura verso il campo
  seats: string[]; // colori dei seggiolini (uno per anello o a settori)
  facade: string;
  roofColor?: string;
  extras?: ("torri" | "travi" | "arco" | "piloni" | "pelle" | "nastri" | "anello-led")[];
  indoor?: boolean;
}

const T = (n: number, depth: number, rise: number) => Array.from({ length: n }, (_, i) => ({ depth: depth * (1 - i * 0.08), rise: rise * (1 + i * 0.15), gap: i ? 2.5 : 0 }));

/** Impianti noti: la chiave è una regex sul nome. */
export const FAMOUS: [RegExp, string, StadiumSpec][] = [
  [/san siro|meazza/i, "San Siro", { field: "calcio", shape: 7, tiers: T(3, 18, 11), roof: "canopy", roofDepth: 30, seats: ["#c0262d", "#1f6f3a", "#1e4fa3"], facade: "#8d8f93", roofColor: "#e5e7eb", extras: ["torri", "travi"] }],
  [/olimpico.*roma|stadio olimpico$/i, "Stadio Olimpico", { field: "calcio", track: true, shape: 2.4, tiers: T(2, 22, 13), roof: "canopy", roofDepth: 28, seats: ["#3b82c4", "#3b82c4"], facade: "#c9c6bd", roofColor: "#f3f4f6" }],
  [/allianz stadium|juventus stadium/i, "Allianz Stadium", { field: "calcio", shape: 6, tiers: T(2, 18, 12), roof: "canopy", roofDepth: 26, seats: ["#f4f4f5", "#18181b"], facade: "#d4d4d8", roofColor: "#f4f4f5", extras: ["piloni"] }],
  [/maradona|san paolo/i, "Stadio Diego Armando Maradona", { field: "calcio", track: true, shape: 2.6, tiers: T(2, 20, 12), roof: "canopy", roofDepth: 24, seats: ["#38a3e0", "#38a3e0"], facade: "#9ca3af", roofColor: "#e5e7eb" }],
  [/bernab[eé]u/i, "Santiago Bernabéu", { field: "calcio", shape: 9, tiers: T(4, 13, 11), roof: "retractable", roofDepth: 40, seats: ["#f4f4f5", "#e5e7eb"], facade: "#c7cbd1", roofColor: "#d1d5db", extras: ["nastri"] }],
  [/camp nou/i, "Spotify Camp Nou", { field: "calcio", shape: 3, tiers: T(3, 20, 12), roof: "canopy", roofDepth: 28, seats: ["#1d4ed8", "#a50044", "#1d4ed8"], facade: "#d6d3d1", roofColor: "#f5f5f4" }],
  [/wembley/i, "Wembley", { field: "calcio", shape: 5, tiers: T(3, 17, 12), roof: "canopy", roofDepth: 32, seats: ["#b91c1c", "#b91c1c", "#b91c1c"], facade: "#cbd5e1", roofColor: "#e2e8f0", extras: ["arco"] }],
  [/old trafford/i, "Old Trafford", { field: "calcio", shape: 9, tiers: T(2, 22, 13), roof: "canopy", roofDepth: 22, seats: ["#c1121f", "#c1121f"], facade: "#7f1d1d", roofColor: "#e5e7eb" }],
  [/anfield/i, "Anfield", { field: "calcio", shape: 9, tiers: T(2, 18, 12), roof: "canopy", roofDepth: 20, seats: ["#c8102e", "#c8102e"], facade: "#9f1239", roofColor: "#e5e7eb" }],
  [/allianz arena/i, "Allianz Arena", { field: "calcio", shape: 2.3, tiers: T(3, 16, 12), roof: "canopy", roofDepth: 30, seats: ["#9ca3af", "#9ca3af", "#9ca3af"], facade: "#dc2626", roofColor: "#f1f5f9", extras: ["pelle"] }],
  [/signal iduna|westfalen/i, "Signal Iduna Park", { field: "calcio", shape: 10, tiers: T(2, 20, 13), roof: "canopy", roofDepth: 24, seats: ["#facc15", "#facc15"], facade: "#52525b", roofColor: "#e5e7eb", extras: ["piloni"] }],
  [/parc des princes/i, "Parc des Princes", { field: "calcio", shape: 4, tiers: T(2, 18, 12), roof: "canopy", roofDepth: 24, seats: ["#1e3a8a", "#dc2626"], facade: "#cbd5e1", roofColor: "#e5e7eb" }],
  [/sofi stadium/i, "SoFi Stadium", { field: "football", shape: 3, tiers: T(3, 18, 12), roof: "full", seats: ["#1e40af", "#1e40af", "#1e40af"], facade: "#cbd5e1", roofColor: "#e0f2fe", extras: ["anello-led"] }],
  [/at&t stadium|cowboys stadium/i, "AT&T Stadium", { field: "football", shape: 3, tiers: T(3, 20, 12), roof: "retractable", seats: ["#1d4ed8", "#e5e7eb", "#1d4ed8"], facade: "#9ca3af", roofColor: "#94a3b8", extras: ["arco"] }],
  [/lambeau/i, "Lambeau Field", { field: "football", shape: 3.2, tiers: T(2, 26, 12), roof: "none", seats: ["#9ca3af", "#203731"], facade: "#203731" }],
  [/arrowhead|geha field/i, "Arrowhead Stadium", { field: "football", shape: 3, tiers: T(3, 18, 12), roof: "none", seats: ["#e31837", "#e31837", "#e31837"], facade: "#b91c1c" }],
  [/mercedes-benz stadium/i, "Mercedes-Benz Stadium", { field: "football", shape: 2.6, tiers: T(3, 18, 12), roof: "retractable", seats: ["#1f2937", "#1f2937", "#1f2937"], facade: "#d1d5db", roofColor: "#cbd5e1", extras: ["anello-led"] }],
  [/metlife/i, "MetLife Stadium", { field: "football", shape: 4, tiers: T(3, 18, 12), roof: "none", seats: ["#1f2937", "#1f2937", "#1f2937"], facade: "#9ca3af" }],
  [/allegiant/i, "Allegiant Stadium", { field: "football", shape: 3, tiers: T(3, 18, 12), roof: "full", seats: ["#111827", "#111827", "#111827"], facade: "#111827", roofColor: "#e5e7eb" }],
  [/madison square garden/i, "Madison Square Garden", { field: "basket", shape: 2, tiers: T(3, 12, 8), roof: "dome", seats: ["#1e3a8a", "#1e3a8a", "#1e3a8a"], facade: "#9ca3af", roofColor: "#cbd5e1", indoor: true, extras: ["anello-led"] }],
  [/crypto\.com arena|staples center/i, "Crypto.com Arena", { field: "basket", shape: 3, tiers: T(3, 12, 8), roof: "full", seats: ["#552583", "#552583", "#552583"], facade: "#9ca3af", roofColor: "#d1d5db", indoor: true }],
  [/chase center/i, "Chase Center", { field: "basket", shape: 3, tiers: T(2, 14, 9), roof: "full", seats: ["#1d428a", "#1d428a"], facade: "#e5e7eb", roofColor: "#e5e7eb", indoor: true }],
  [/td garden/i, "TD Garden", { field: "basket", shape: 4, tiers: T(2, 13, 9), roof: "full", seats: ["#166534", "#166534"], facade: "#6b7280", roofColor: "#d1d5db", indoor: true }],
  [/united center/i, "United Center", { field: "basket", shape: 4, tiers: T(3, 12, 8), roof: "full", seats: ["#ce1141", "#ce1141", "#ce1141"], facade: "#78716c", roofColor: "#d6d3d1", indoor: true }],
  [/forum|mediolanum|assago/i, "Unipol Forum", { field: "basket", shape: 3, tiers: T(2, 12, 8), roof: "full", seats: ["#dc2626", "#dc2626"], facade: "#9ca3af", roofColor: "#d1d5db", indoor: true }],
];

export function famousSpec(name: string): { title: string; spec: StadiumSpec } | null {
  const f = FAMOUS.find(([r]) => r.test(name));
  return f ? { title: f[1], spec: f[2] } : null;
}

/** Modello generico da sport e capienza. */
export function genericSpec(sport: string, capacity?: number, indoor?: boolean): StadiumSpec {
  const cap = capacity ?? 0;
  if (sport === "basket" || sport === "pallavolo" || sport === "pallamano" || sport === "hockey" || indoor) {
    const n = cap > 15000 ? 3 : cap > 6000 ? 2 : 1;
    return { field: sport === "hockey" ? "hockey" : "basket", shape: 3, tiers: T(n, 11, 7), roof: "full", seats: ["#2563eb", "#2563eb", "#2563eb"], facade: "#9ca3af", roofColor: "#d1d5db", indoor: true };
  }
  const n = cap > 60000 ? 3 : cap > 25000 ? 2 : 1;
  const nfl = sport === "football-americano";
  return { field: nfl ? "football" : "calcio", shape: nfl ? 3 : 6, tiers: T(n, cap > 15000 ? 18 : 12, 11), roof: cap > 20000 ? "canopy" : "none", roofDepth: 22, seats: ["#475569", "#475569", "#475569"], facade: "#a1a1aa", roofColor: "#e5e7eb" };
}

/** Misure del terreno di gioco in metri (lunghezza, larghezza) compresi i margini. */
export function fieldSize(f: Field, track?: boolean): [number, number] {
  const base: Record<Field, [number, number]> = { calcio: [115, 76], football: [120, 56], basket: [38, 24], hockey: [66, 32], atletica: [176, 92] };
  return track ? [176, 92] : base[f];
}
