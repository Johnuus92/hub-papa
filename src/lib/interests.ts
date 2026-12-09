import type { Interests } from "./types";

const STOP = new Set(
  `il lo la i gli le un uno una di a da in con su per tra fra e o ma se che chi non più come dopo prima anche ancora sono è era nel nella nei negli nelle del della dei degli delle al alla ai agli alle dal dalla dai sul sulla sui questo questa quello quella oggi ieri via nuovo nuova
  the a an and or of to in on for with at by from is are was were be been as it its this that these those after before new over into about up out says said will would can could has have had not no more than how why what who`.split(/\s+/),
);

export function keywords(title: string): string[] {
  return [
    ...new Set(
      title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)),
    ),
  ];
}

const DECAY = 0.985;
const MAX_WORDS = 400;

function decayed(rec: Record<string, number>) {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec)) {
    const n = v * DECAY;
    if (Math.abs(n) > 0.05) out[k] = n;
  }
  return out;
}

/** Aggiorna i pesi: +1 per un clic o un salvataggio, -1 per "non mi interessa". */
export function learn(i: Interests, sourceId: string, title: string, weight: number): Interests {
  const sources = decayed(i.sources);
  const words = decayed(i.words);
  sources[sourceId] = (sources[sourceId] ?? 0) + weight;
  for (const w of keywords(title)) words[w] = (words[w] ?? 0) + weight;
  const trimmed = Object.fromEntries(
    Object.entries(words)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .slice(0, MAX_WORDS),
  );
  return { sources, words: trimmed };
}

/** Punteggio "per te": recenza + affinità con fonte e parole. */
export function score(i: Interests, sourceId: string, title: string, date: string | null): number {
  const hours = date ? Math.max(0, (Date.now() - new Date(date).getTime()) / 3_600_000) : 72;
  const recency = 3 / (1 + hours / 12);
  const src = i.sources[sourceId] ?? 0;
  const srcScore = Math.sign(src) * Math.log1p(Math.abs(src)) * 0.6;
  let wordScore = 0;
  for (const w of keywords(title)) {
    const v = i.words[w];
    if (v) wordScore += Math.sign(v) * Math.log1p(Math.abs(v)) * 0.5;
  }
  return recency + srcScore + Math.max(-3, Math.min(3, wordScore));
}

export function topWords(i: Interests, n = 8): string[] {
  return Object.entries(i.words)
    .filter(([, v]) => v > 0.8)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}
