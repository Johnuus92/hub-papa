import type { Asset, BondInfo, Trade } from "./types";

/* ---------------- Posizioni ---------------- */

export interface Position {
  asset: Asset;
  qty: number;
  avgCost: number; // prezzo medio di carico (valuta del titolo; % per obbligazioni)
  costBasis: number; // costo totale residuo, commissioni incluse (valuta del titolo)
  realized: number; // utile/perdita realizzati (valuta del titolo)
}

const isBond = (a: Asset) => a.kind === "obbligazione";
/** Valore di una quantità a un prezzo: per le obbligazioni il prezzo è in % del nominale. */
export const lineValue = (a: Asset, qty: number, price: number) => (isBond(a) ? (qty * price) / 100 : qty * price);

/** Metodo del costo medio ponderato. */
export function positions(assets: Asset[], trades: Trade[]): Position[] {
  const byId = new Map(assets.map((a) => [a.id, a]));
  const acc = new Map<string, Position>();
  for (const t of [...trades].sort((a, b) => a.date.localeCompare(b.date))) {
    const asset = byId.get(t.assetId);
    if (!asset) continue;
    const p = acc.get(t.assetId) ?? { asset, qty: 0, avgCost: 0, costBasis: 0, realized: 0 };
    if (t.side === "acquisto") {
      p.costBasis += lineValue(asset, t.qty, t.price) + t.fees;
      p.qty += t.qty;
    } else {
      const q = Math.min(t.qty, p.qty);
      const costOut = p.qty > 0 ? (p.costBasis * q) / p.qty : 0;
      p.realized += lineValue(asset, q, t.price) - t.fees - costOut;
      p.costBasis -= costOut;
      p.qty -= q;
    }
    p.avgCost = p.qty > 0 ? (isBond(asset) ? (p.costBasis / p.qty) * 100 : p.costBasis / p.qty) : 0;
    acc.set(t.assetId, p);
  }
  return [...acc.values()];
}

/* ---------------- Obbligazioni ---------------- */

function addMonths(d: Date, m: number) {
  const x = new Date(d);
  x.setMonth(x.getMonth() + m);
  return x;
}

/** Date di stacco cedola future (dalla scadenza all'indietro). */
export function couponDates(b: BondInfo, from = new Date()): Date[] {
  const step = 12 / b.frequency;
  const maturity = new Date(b.maturity + "T12:00:00");
  const out: Date[] = [];
  for (let d = maturity; d > from; d = addMonths(d, -step)) out.unshift(d);
  return out;
}

/** Rendimento a scadenza lordo annuo (%), dato il prezzo secco in % del nominale. */
export function yieldToMaturity(b: BondInfo, cleanPrice: number, today = new Date()): number | null {
  const dates = couponDates(b, today);
  if (dates.length === 0 || cleanPrice <= 0) return null;
  const f = b.frequency;
  const c = b.coupon / f;
  const step = 12 / f;
  const prev = addMonths(dates[0], -step);
  const period = dates[0].getTime() - prev.getTime();
  const frac = Math.max(0, Math.min(1, (dates[0].getTime() - today.getTime()) / period)); // frazione di periodo al prossimo stacco
  const accrued = c * (1 - frac);
  const dirty = cleanPrice + accrued;

  const pv = (y: number) => {
    const r = y / f;
    let s = 0;
    dates.forEach((_, i) => {
      const t = frac + i;
      s += c / Math.pow(1 + r, t);
    });
    s += 100 / Math.pow(1 + r, frac + dates.length - 1);
    return s;
  };
  let lo = -0.5, hi = 1.5;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > dirty) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 100;
}

/** Cedole attese (lorde) nei prossimi `months` mesi per un nominale. */
export function upcomingCoupons(b: BondInfo, nominal: number, months = 12, from = new Date()) {
  const until = addMonths(from, months);
  return couponDates(b, from)
    .filter((d) => d <= until)
    .map((d) => ({ date: d, amount: (nominal * b.coupon) / 100 / b.frequency }));
}

/* ---------------- Stime ---------------- */

/** Valore anno per anno con versamento mensile e rendimento annuo (capitalizzazione mensile). */
export function project(start: number, monthly: number, ratePct: number, years: number, inflationPct = 0): number[] {
  const r = Math.pow(1 + ratePct / 100, 1 / 12) - 1;
  const infl = Math.pow(1 + inflationPct / 100, 1 / 12) - 1;
  const out = [start];
  let v = start;
  for (let m = 1; m <= years * 12; m++) {
    v = v * (1 + r) + monthly;
    if (m % 12 === 0) out.push(v / Math.pow(1 + infl, m));
  }
  return out;
}
