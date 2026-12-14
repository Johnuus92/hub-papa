import { Award, Baseball, Basketball, Bike, CarFront, CircleDot, Disc, Disc3, Football, Gamepad2, Goal, Hand, Shield, Swords, Target, Volleyball, Waves, type LucideIcon } from "lucide-react";
/**
 * Modello comune dei dati sportivi. Fonte principale: Sofascore (dal browser, fonte non ufficiale);
 * riserva: ESPN e Jolpica tramite il server dell'hub. Gli id portano la fonte davanti:
 *   s:123            → Sofascore
 *   e:ita.1:110      → ESPN (campionato:id)
 */
export interface Sport {
  key: string; // usato negli indirizzi (/sport?s=calcio)
  name: string;
  sofa: string; // slug Sofascore
  espn?: { sport: string; leagues: string[] }; // riserva ESPN, se esiste
  icon: LucideIcon; // icona per il menu
  main?: boolean; // nel menu principale (gli altri sotto «Altri»)
}

export const SPORTS: Sport[] = [
  { key: "calcio", name: "Calcio", sofa: "football", icon: Goal, main: true, espn: { sport: "soccer", leagues: [] } },
  { key: "tennis", name: "Tennis", sofa: "tennis", icon: CircleDot, main: true },
  { key: "basket", name: "Basket", sofa: "basketball", icon: Basketball, main: true, espn: { sport: "basketball", leagues: ["nba", "wnba", "mens-college-basketball"] } },
  { key: "pallavolo", name: "Pallavolo", sofa: "volleyball", icon: Volleyball, main: true },
  { key: "motori", name: "Motori", sofa: "motorsport", icon: CarFront, main: true },
  { key: "rugby", name: "Rugby", sofa: "rugby", icon: Shield, main: true },
  { key: "football-americano", name: "Football americano", sofa: "american-football", icon: Football, main: true, espn: { sport: "football", leagues: ["nfl", "college-football"] } },
  { key: "hockey", name: "Hockey su ghiaccio", sofa: "ice-hockey", icon: Disc, espn: { sport: "hockey", leagues: ["nhl"] } },
  { key: "baseball", name: "Baseball", sofa: "baseball", icon: Baseball, espn: { sport: "baseball", leagues: ["mlb"] } },
  { key: "pallamano", name: "Pallamano", sofa: "handball", icon: Hand },
  { key: "pallanuoto", name: "Pallanuoto", sofa: "waterpolo", icon: Waves },
  { key: "calcio-a-5", name: "Calcio a 5", sofa: "futsal", icon: Goal },
  { key: "ciclismo", name: "Ciclismo", sofa: "cycling", icon: Bike },
  { key: "freccette", name: "Freccette", sofa: "darts", icon: Target },
  { key: "snooker", name: "Snooker", sofa: "snooker", icon: Disc3 },
  { key: "ping-pong", name: "Tennis tavolo", sofa: "table-tennis", icon: CircleDot },
  { key: "mma", name: "MMA", sofa: "mma", icon: Swords },
  { key: "cricket", name: "Cricket", sofa: "cricket", icon: Award },
  { key: "esport", name: "eSport", sofa: "esports", icon: Gamepad2 },
];
export const sportOf = (key: string) => SPORTS.find((s) => s.key === key) ?? SPORTS[0];
export const sportBySofa = (slug: string) => SPORTS.find((s) => s.sofa === slug);

export type Src = "s" | "e";
export interface Ref {
  id: string; // con prefisso di fonte
  name: string;
  short?: string;
  logo?: string;
}
export interface Comp extends Ref {
  colors?: { primary: string; secondary: string }; // colori della competizione (Sofascore)
  country?: string;
  flag?: string; // sigla paese a 2 lettere
  sport: string; // chiave SPORTS
  priority?: number; // per ordinare le competizioni
}
export interface Side extends Ref {
  score?: string;
  winner?: boolean;
}
export interface Ev {
  id: string;
  sport: string;
  comp: Comp;
  date: string; // ISO
  state: "pre" | "in" | "post";
  status: string; // «20:45», «67'», «Intervallo», «Finale», «Rinviata»
  home: Side;
  away: Side;
  round?: string;
}

export interface StandingRowX {
  rank: number;
  team: Ref;
  played: number;
  win: number;
  draw: number;
  loss: number;
  gf: number;
  ga: number;
  diff: number;
  points: number;
  pct?: string;
  zone?: { color: string; label: string };
  seed?: number;
  clinch?: string;
  extra?: { key: string; label: string; title: string; value: string }[];
}
export interface TableX {
  name: string;
  rows: StandingRowX[];
  kind?: "conference" | "division";
}
export interface TopList {
  key: string;
  label: string; // «Gol», «Assist», «Voto medio»…
  rows: { player: Ref; team?: Ref; value: string; extra?: string }[];
}
export interface CompPage {
  comp: Comp;
  seasons: { id: string; name: string }[];
  season?: string;
  tables: TableX[];
  last: Ev[];
  next: Ev[];
  top: TopList[];
  src: Src;
}
export interface PlayerStatRow {
  player: Ref;
  team?: Ref;
  rating?: number;
  appearances?: number;
  minutesPlayed?: number;
  goals?: number;
  assists?: number;
  expectedGoals?: number;
}
export interface TeamPage {
  team: Ref & { country?: string; venue?: string; manager?: string; sport: string };
  next: Ev[];
  last: Ev[];
  comps: Comp[];
  players: { id: string; name: string; pos?: string; number?: string; country?: string; age?: number; photo?: string }[];
  src: Src;
}
export interface PlayerPage {
  player: Ref & { team?: Ref; pos?: string; number?: string; country?: string; age?: number; height?: number; foot?: string; value?: string };
  seasons: { comp: Comp; season: { id: string; name: string } }[];
  stats: { label: string; value: string }[];
  statsOf?: string; // «Serie A 26/27»
  last: Ev[];
  src: Src;
}
export interface Highlight {
  title: string;
  subtitle?: string;
  url: string;
  thumb?: string;
  youtube?: string; // id del video, se è su YouTube (si guarda nel lettore dell'hub)
  video?: string; // file video diretto (ESPN), si guarda dentro l'hub
}

/** Ordine «come Sofascore»: prima le competizioni seguite, poi le più importanti, poi per paese. */
export const COMP_PRIORITY: Record<string, number> = {
  // Sofascore unique-tournament id → priorità (più alto = prima)
  "s:23": 100, // Serie A
  "s:7": 99, // Champions League
  "s:679": 97, // Europa League
  "s:17015": 96, // Conference League
  "s:328": 95, // Coppa Italia
  "s:17": 94, // Premier League
  "s:8": 93, // LaLiga
  "s:35": 92, // Bundesliga
  "s:34": 91, // Ligue 1
  "s:53": 90, // Serie B
  "s:10783": 89, // Nations League
  "s:132": 88, // NBA
};

export function liveMinute(e: { status?: { type?: string; description?: string; code?: number }; time?: { currentPeriodStartTimestamp?: number; initial?: number; max?: number; extra?: number } }, now: number): string | null {
  const d = e.status?.description ?? "";
  if (/halftime|^ht$|pause/i.test(d)) return "Intervallo";
  const start = e.time?.currentPeriodStartTimestamp;
  if (!start) return null;
  const base = /2nd half|second half/i.test(d) ? 45 : /1st extra/i.test(d) ? 90 : /2nd extra/i.test(d) ? 105 : 0;
  const cap = base === 0 ? 45 : base === 45 ? 90 : base === 90 ? 105 : 120;
  const m = base + Math.floor((now / 1000 - start) / 60) + 1;
  return m > cap ? `${cap}+${m - cap}'` : `${Math.max(1, m)}'`;
}

export const STATUS_IT: Record<string, string> = {
  "1st half": "1° tempo",
  "2nd half": "2° tempo",
  Halftime: "Intervallo",
  Ended: "Finale",
  AET: "Finale d.t.s.",
  AP: "Finale d.c.r.",
  "After penalties": "Finale d.c.r.",
  "After extra time": "Finale d.t.s.",
  Postponed: "Rinviata",
  Canceled: "Annullata",
  Cancelled: "Annullata",
  Interrupted: "Interrotta",
  Abandoned: "Sospesa",
  "1st quarter": "1° quarto",
  "2nd quarter": "2° quarto",
  "3rd quarter": "3° quarto",
  "4th quarter": "4° quarto",
  "1st set": "1° set",
  "2nd set": "2° set",
  "3rd set": "3° set",
  "4th set": "4° set",
  "5th set": "5° set",
  "1st period": "1° periodo",
  "2nd period": "2° periodo",
  "3rd period": "3° periodo",
  Overtime: "Supplementari",
  Penalties: "Rigori",
  "Extra time": "Supplementari",
  Pause: "Pausa",
  "Not started": "",
};

export const ageOf = (ts?: number) => (ts ? Math.floor((Date.now() / 1000 - ts) / (365.25 * 86400)) : undefined);

const REGION_IT: Record<string, string> = { England: "Inghilterra", Scotland: "Scozia", Wales: "Galles", "Northern Ireland": "Irlanda del Nord", World: "Mondo", Europe: "Europa", International: "Internazionale", "South America": "Sud America", "North & Central America": "Nord e Centro America", Asia: "Asia", Africa: "Africa", Oceania: "Oceania" };
let names: Intl.DisplayNames | null = null;
/** Nome del paese in italiano (Sofascore li dà in inglese). */
export function countryIt(name?: string, alpha2?: string): string | undefined {
  if (!name && !alpha2) return undefined;
  if (name && REGION_IT[name]) return REGION_IT[name];
  if (alpha2 && /^[A-Za-z]{2}$/.test(alpha2) && !/^(EN|WA|SX|NI)$/i.test(alpha2)) {
    try {
      names ??= new Intl.DisplayNames(["it"], { type: "region" });
      const n = names.of(alpha2.toUpperCase());
      if (n && n !== alpha2.toUpperCase()) return n;
    } catch {
      /* sigla sconosciuta */
    }
  }
  return name;
}
/** Bandierina emoji, solo per sigle ISO vere (Inghilterra, Scozia… non ne hanno una semplice). */
export const flagEmoji = (c?: string) => (c && /^[a-z]{2}$/i.test(c) && !/^(en|wa|sx|ni)$/i.test(c) ? String.fromCodePoint(...[...c.toUpperCase()].map((x) => 0x1f1a5 + x.charCodeAt(0))) : "");
