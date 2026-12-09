"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson } from "@/lib/fetcher";
import { parseAmount, todayIso } from "@/lib/budget";
import type { Asset, AssetKind } from "@/lib/types";

interface Hit { symbol: string; name: string; exchange: string; type: string }

const KINDS: [AssetKind, string][] = [["azione", "Azione"], ["etf", "ETF"], ["obbligazione", "Obbligazione"], ["fondo", "Fondo"], ["altro", "Altro"]];

function guessCurrency(symbol: string) {
  if (/\.(MI|PA|DE|F|AS|MC|BR|LS|VI|HE)$/i.test(symbol)) return "EUR";
  if (/\.L$/i.test(symbol)) return "GBP";
  if (/\.SW$/i.test(symbol)) return "CHF";
  if (/\.T$/i.test(symbol)) return "JPY";
  return "USD";
}

/** Nuovo movimento: sceglie un titolo esistente o ne crea uno (con ricerca gratuita per nome o ISIN). */
export default function TradeForm({ portfolioId }: { portfolioId: string }) {
  const { state, update } = useHub();
  const assets = state.portfolios.assets;
  const [assetId, setAssetId] = useState<string>(assets[0]?.id ?? "nuovo");
  const [side, setSide] = useState<"acquisto" | "vendita">("acquisto");
  const [date, setDate] = useState(todayIso());
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  const [fees, setFees] = useState("");
  const [err, setErr] = useState("");

  // nuovo titolo
  const [kind, setKind] = useState<AssetKind>("azione");
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [isin, setIsin] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [coupon, setCoupon] = useState("");
  const [freq, setFreq] = useState<1 | 2 | 4>(2);
  const [maturity, setMaturity] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);

  const isNew = assetId === "nuovo";
  const selected = assets.find((a) => a.id === assetId);
  const bond = isNew ? kind === "obbligazione" : selected?.kind === "obbligazione";

  async function search() {
    if (!query.trim()) return;
    setSearching(true);
    try {
      setHits(await getJson<Hit[]>(`/api/symbols?q=${encodeURIComponent(query.trim())}`));
    } catch (e) {
      setErr((e as Error).message);
      setHits([]);
    } finally {
      setSearching(false);
    }
  }

  function pick(h: Hit) {
    setSymbol(h.symbol);
    setName(h.name);
    setCurrency(guessCurrency(h.symbol));
    if (/etf/i.test(h.type)) setKind("etf");
    else if (/fund|fondo/i.test(h.type)) setKind("fondo");
    else if (/bond|obblig/i.test(h.type)) setKind("obbligazione");
    else setKind("azione");
    if (/^[A-Z]{2}[A-Z0-9]{9}\d/.test(query.trim().toUpperCase())) setIsin(query.trim().toUpperCase());
    setHits(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    const q = parseAmount(qty);
    const p = parseAmount(price);
    const f = fees.trim() ? parseAmount(fees) : 0;
    if (!(q > 0) || !(p > 0) || !Number.isFinite(f)) {
      setErr("Controlla quantità, prezzo e commissioni.");
      return;
    }
    let aid = assetId;
    let newAsset: Asset | null = null;
    if (isNew) {
      if (!name.trim()) {
        setErr("Dai un nome al titolo.");
        return;
      }
      if (kind === "obbligazione" && (!maturity || !(parseAmount(coupon) >= 0))) {
        setErr("Per un'obbligazione servono cedola e scadenza.");
        return;
      }
      aid = newId();
      newAsset = {
        id: aid,
        kind,
        name: name.trim(),
        symbol: symbol.trim(),
        isin: isin.trim().toUpperCase(),
        currency,
        manualPrice: symbol.trim() ? null : p,
        manualPriceDate: symbol.trim() ? null : date,
        bond: kind === "obbligazione" ? { coupon: parseAmount(coupon) || 0, frequency: freq, maturity } : null,
      };
    }
    update((s) => ({
      ...s,
      portfolios: {
        ...s.portfolios,
        assets: newAsset ? [...s.portfolios.assets, newAsset] : s.portfolios.assets,
        trades: [...s.portfolios.trades, { id: newId(), portfolioId, assetId: aid, date, side, qty: q, price: p, fees: f }],
      },
    }));
    setQty("");
    setPrice("");
    setFees("");
    if (isNew) {
      setAssetId(aid);
      setName("");
      setSymbol("");
      setIsin("");
      setQuery("");
      setKind("azione");
      setCurrency("EUR");
      setCoupon("");
      setMaturity("");
      setHits(null);
    }
  }

  return (
    <form onSubmit={submit} className="card flex flex-col gap-3">
      <h2 className="text-[1.15em] font-semibold">Nuovo movimento</h2>
      <div className="flex flex-wrap gap-2">
        {(["acquisto", "vendita"] as const).map((s) => (
          <button key={s} type="button" className={`chip ${side === s ? "chip-active" : ""}`} onClick={() => setSide(s)} aria-pressed={side === s}>
            {s === "acquisto" ? "Acquisto" : "Vendita"}
          </button>
        ))}
        <select className="input w-auto min-w-64 flex-1" value={assetId} onChange={(e) => setAssetId(e.target.value)} aria-label="Titolo">
          {assets.map((a) => <option key={a.id} value={a.id}>{a.name}{a.symbol ? ` (${a.symbol})` : ""}</option>)}
          <option value="nuovo">+ Nuovo titolo…</option>
        </select>
      </div>

      {isNew && (
        <fieldset className="flex flex-col gap-2 rounded-lg border border-line p-3">
          <legend className="px-1 font-medium">Nuovo titolo</legend>
          <div className="flex flex-wrap gap-2">
            <input className="input min-w-56 flex-1" placeholder="Cerca per nome, sigla o ISIN (es. Eni, IT0003132476)" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} aria-label="Cerca titolo" />
            <button type="button" className="btn" onClick={search} disabled={searching}>{searching ? "Cerco…" : "Cerca"}</button>
          </div>
          {hits && (
            <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
              {hits.length === 0 && <li className="p-2 text-muted">Nessun risultato: inserisci i dati a mano qui sotto, il prezzo lo aggiorni tu.</li>}
              {hits.map((h) => (
                <li key={h.symbol}>
                  <button type="button" className="flex w-full items-center gap-3 p-2 text-left hover:bg-hover" onClick={() => pick(h)}>
                    <span className="font-medium">{h.name}</span>
                    <span className="text-[0.85em] text-muted">{h.symbol} · {h.exchange} · {h.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value as AssetKind)} aria-label="Tipo">
              {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <input className="input lg:col-span-2" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome titolo" />
            <input className="input" placeholder="Simbolo (vuoto = prezzo a mano)" value={symbol} onChange={(e) => setSymbol(e.target.value)} aria-label="Simbolo per il prezzo automatico" />
            <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Valuta">
              {["EUR", "USD", "GBP", "CHF", "JPY"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          {kind === "obbligazione" && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input className="input" placeholder="ISIN" value={isin} onChange={(e) => setIsin(e.target.value)} aria-label="ISIN" />
              <input className="input" inputMode="decimal" placeholder="Cedola annua % (es. 3,85)" value={coupon} onChange={(e) => setCoupon(e.target.value)} aria-label="Cedola annua in percentuale" />
              <select className="input" value={freq} onChange={(e) => setFreq(Number(e.target.value) as 1 | 2 | 4)} aria-label="Frequenza cedola">
                <option value={1}>Annuale</option>
                <option value={2}>Semestrale</option>
                <option value={4}>Trimestrale</option>
              </select>
              <label className="flex items-center gap-2">
                <span className="whitespace-nowrap text-muted">Scadenza</span>
                <input type="date" className="input flex-1" value={maturity} onChange={(e) => setMaturity(e.target.value)} />
              </label>
            </div>
          )}
        </fieldset>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data" required />
        <input className="input text-right" inputMode="decimal" placeholder={bond ? "Nominale (es. 10000)" : "Quantità"} value={qty} onChange={(e) => setQty(e.target.value)} aria-label={bond ? "Valore nominale" : "Quantità"} />
        <input className="input text-right" inputMode="decimal" placeholder={bond ? "Prezzo % (es. 98,50)" : "Prezzo unitario"} value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Prezzo" />
        <input className="input text-right" inputMode="decimal" placeholder="Commissioni" value={fees} onChange={(e) => setFees(e.target.value)} aria-label="Commissioni" />
        <button className="btn btn-primary">Registra</button>
      </div>
      {err && <p className="text-critical" role="alert">{err}</p>}
    </form>
  );
}
