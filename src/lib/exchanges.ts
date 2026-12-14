/** Borse principali e orari della sessione continua (festività non considerate). */
export interface Exchange {
  name: string;
  tz: string;
  open: [number, number];
  close: [number, number];
}

export const EXCHANGES: Exchange[] = [
  { name: "Milano", tz: "Europe/Rome", open: [9, 0], close: [17, 30] },
  { name: "Francoforte", tz: "Europe/Berlin", open: [9, 0], close: [17, 30] },
  { name: "Londra", tz: "Europe/London", open: [8, 0], close: [16, 30] },
  { name: "New York", tz: "America/New_York", open: [9, 30], close: [16, 0] },
  { name: "Tokyo", tz: "Asia/Tokyo", open: [9, 0], close: [15, 30] },
];

function partsIn(tz: string, d: Date) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const get = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  return { weekday: get("weekday"), minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function isOpen(ex: Exchange, d: Date) {
  const p = partsIn(ex.tz, d);
  if (p.weekday === "Sat" || p.weekday === "Sun") return false;
  return p.minutes >= ex.open[0] * 60 + ex.open[1] && p.minutes < ex.close[0] * 60 + ex.close[1];
}
