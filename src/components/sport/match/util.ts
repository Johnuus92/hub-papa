export type { MatchDetail } from "@/lib/sport";
/** «90'+3'» → 93 */
export const minuteOfLabel = (s: string) => {
  const m = /(\d+)'?\s*(?:\+\s*(\d+))?/.exec(s);
  return m ? Number(m[1]) + (Number(m[2]) || 0) : 0;
};
