import { SOFA_ESPN } from "@/lib/sport";


/** Colori di riserva delle competizioni principali, se la fonte non li dà. */
const THEMES: Record<string, { primary: string; secondary: string }> = {
  "s:23": { primary: "#1b4fbd", secondary: "#0b2a6b" },
  "s:7": { primary: "#1d3a8f", secondary: "#0b1640" },
  "s:679": { primary: "#f26e21", secondary: "#c8102e" },
  "s:17015": { primary: "#19b86b", secondary: "#0a6b3d" },
  "s:17": { primary: "#6c2bd9", secondary: "#38003c" },
  "s:8": { primary: "#ff4b44", secondary: "#8a1c1a" },
  "s:35": { primary: "#d20515", secondary: "#6b0a0a" },
  "s:34": { primary: "#2a5bd7", secondary: "#091c3e" },
  "s:328": { primary: "#009246", secondary: "#ce2b37" },
};
export function themeOf(id: string): { primary: string; secondary: string } {
  const sofa = id.startsWith("s:") ? id : Object.entries(SOFA_ESPN).find(([, e]) => e === id.replace(/^e:/, ""))?.[0];
  return (sofa ? THEMES[sofa] : undefined) ?? { primary: "#16a34a", secondary: "#0f5132" };
}
