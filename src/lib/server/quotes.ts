import "server-only";
import { cacheLife } from "next/cache";

export interface Quote {
  symbol: string;
  price: number;
  prevClose: number | null;
  currency: string;
  name: string | null;
  time: string | null;
  source: "yahoo";
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/**
 * Prezzo da Yahoo Finance (endpoint pubblico dei grafici, gratuito e senza chiave, non ufficiale).
 * Copre Borsa di Milano (suffisso .MI), USA, ETF, cambi (EURUSD=X) e indici.
 */
async function yahooQuote(symbol: string): Promise<Quote> {
  "use cache";
  cacheLife("minutes");
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Prezzo non disponibile per ${symbol} (${res.status})`);
  const data = (await res.json()) as {
    chart: {
      result?: { meta: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number; currency?: string; longName?: string; shortName?: string; regularMarketTime?: number } }[];
      error?: { description?: string } | null;
    };
  };
  const meta = data.chart.result?.[0]?.meta;
  if (!meta?.regularMarketPrice) throw new Error(data.chart.error?.description ?? `Simbolo ${symbol} non trovato`);
  return {
    symbol,
    price: meta.regularMarketPrice,
    prevClose: meta.previousClose ?? meta.chartPreviousClose ?? null,
    currency: meta.currency ?? "EUR",
    name: meta.longName ?? meta.shortName ?? null,
    time: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
    source: "yahoo",
  };
}

export async function getQuotes(symbols: string[]): Promise<{ quotes: Record<string, Quote>; errors: Record<string, string> }> {
  const quotes: Record<string, Quote> = {};
  const errors: Record<string, string> = {};
  await Promise.all(
    symbols.map(async (s) => {
      try {
        quotes[s] = await yahooQuote(s);
      } catch (e) {
        errors[s] = (e as Error).message;
      }
    }),
  );
  return { quotes, errors };
}

export interface SearchHit {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

/** Ricerca titoli per nome o ISIN (Yahoo, gratuito). */
export async function searchSymbols(q: string): Promise<SearchHit[]> {
  "use cache";
  cacheLife("hours");
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0&lang=it-IT&region=IT`;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Ricerca non disponibile (${res.status})`);
  const d = (await res.json()) as { quotes?: { symbol: string; longname?: string; shortname?: string; exchDisp?: string; typeDisp?: string }[] };
  return (d.quotes ?? [])
    .filter((x) => x.symbol)
    .map((x) => ({ symbol: x.symbol, name: x.longname ?? x.shortname ?? x.symbol, exchange: x.exchDisp ?? "", type: x.typeDisp ?? "" }));
}
