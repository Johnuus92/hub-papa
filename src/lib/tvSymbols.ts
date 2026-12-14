/**
 * Alcuni simboli TradingView non si possono mostrare nei widget gratuiti (licenze di S&P, Nasdaq,
 * Borsa Italiana per gli indici…): il widget mostra un punto esclamativo rosso al posto del valore.
 * Qui li si sostituisce con fonti equivalenti che TradingView permette nei widget
 * (le stesse usate negli esempi ufficiali: INDEX:…, FOREXCOM:…).
 */
const FIX: Record<string, string> = {
  FTSEMIB: "INDEX:FTSEMIB",
  "MIL:FTSEMIB": "INDEX:FTSEMIB",
  "FTSE:FTSEMIB": "INDEX:FTSEMIB",
  "TVC:FTMIB": "INDEX:FTSEMIB",
  "SP:SPX": "FOREXCOM:SPXUSD",
  SPX: "FOREXCOM:SPXUSD",
  "TVC:SPX": "FOREXCOM:SPXUSD",
  "NASDAQ:NDX": "FOREXCOM:NSXUSD",
  NDX: "FOREXCOM:NSXUSD",
  "NASDAQ:IXIC": "FOREXCOM:NSXUSD",
  "DJ:DJI": "FOREXCOM:DJI",
  "TVC:DJI": "FOREXCOM:DJI",
  DJI: "FOREXCOM:DJI",
  "XETR:DAX": "INDEX:DEU40",
  "TVC:DAX": "INDEX:DEU40",
  DAX: "INDEX:DEU40",
  "TVC:SX5E": "INDEX:SX5E",
  "TVC:UKX": "FOREXCOM:UKXGBP",
  "TVC:CAC40": "INDEX:CAC40",
  "TVC:NI225": "INDEX:NKY",
  "TVC:DXY": "INDEX:DXY",
};

export function widgetSymbol(sym: string): string {
  return FIX[sym.trim().toUpperCase()] ?? sym;
}

/** Corregge tutti i simboli dentro la configurazione di un widget. */
export function fixWidgetConfig<T>(v: T): T {
  if (Array.isArray(v)) return v.map(fixWidgetConfig) as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = (k === "symbol" || k === "proName" || k === "s") && typeof x === "string" ? widgetSymbol(x) : fixWidgetConfig(x);
    return out as T;
  }
  return v;
}
