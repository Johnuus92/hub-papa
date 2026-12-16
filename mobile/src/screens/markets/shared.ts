/** Opzioni dei grafici: le stesse della pagina Borsa dell'app web. */
export const INTERVALS = [
  ["1", "1 min"], ["5", "5 min"], ["15", "15 min"], ["60", "1 ora"], ["240", "4 ore"],
  ["D", "Giorno"], ["W", "Settimana"], ["M", "Mese"],
] as const;
export const STYLES = [
  ["1", "Candele"], ["0", "Barre"], ["2", "Linea"], ["3", "Area"], ["8", "Heikin-Ashi"],
  ["9", "Candele vuote"], ["10", "Baseline"], ["4", "Renko"], ["7", "Line break"], ["6", "Point & figure"],
] as const;
export const STUDY_SETS: { id: string; label: string; studies: string[] }[] = [
  { id: "nessuno", label: "Nessun indicatore", studies: [] },
  { id: "tendenza", label: "Tendenza: medie 50/200 + volumi", studies: ["STD;SMA", "STD;EMA", "STD;Volume"] },
  { id: "momentum", label: "Momentum: RSI + MACD", studies: ["STD;RSI", "STD;MACD"] },
  { id: "volatilita", label: "Volatilità: Bollinger + ATR", studies: ["STD;Bollinger_Bands", "STD;Average_True_Range"] },
  { id: "completo", label: "Completo: Bollinger, RSI, MACD, volumi", studies: ["STD;Bollinger_Bands", "STD;RSI", "STD;MACD", "STD;Volume"] },
];
export const EXAMPLES = [
  ["INDEX:FTSEMIB", "FTSE MIB"], ["MIL:ENI", "Eni"], ["MIL:ISP", "Intesa Sanpaolo"], ["NASDAQ:AAPL", "Apple"],
  ["FOREXCOM:SPXUSD", "S&P 500"], ["TVC:IT10Y", "BTP 10 anni (rendimento)"], ["TVC:DE10Y", "Bund 10 anni"], ["FX:EURUSD", "Euro/Dollaro"],
  ["TVC:GOLD", "Oro"], ["TVC:UKOIL", "Petrolio Brent"],
] as const;
