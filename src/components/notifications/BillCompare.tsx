"use client";

import { Flame, Lightbulb } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson } from "@/lib/fetcher";
import { formatEur, parseAmount } from "@/lib/budget";
import type { BillProfile } from "@/lib/types";

interface Offer { code: string; name: string; site: string; url: string; annual: number; unit: number; fixed: number }
interface Result { date: string; use: number; total: number; fisso: Offer[]; variabile: Offer[] }

const UNIT = { luce: "kWh", gas: "Smc" } as const;
const DEFAULT_USE = { luce: 2700, gas: 1400 } as const;

/** Costo annuo della parte venditore con i dati della propria bolletta (IVA, imposte e oneri esclusi). */
export function myCost(b: BillProfile) {
  if (b.unitPrice == null || b.monthlyFee == null) return null;
  return b.monthlyFee * 12 + (b.annualUse ?? DEFAULT_USE[b.type]) * b.unitPrice;
}

/** Confronto discreto delle bollette luce e gas con le offerte del Portale Offerte ARERA. */
export default function BillCompare() {
  const { state } = useHub();
  const [open, setOpen] = useState(false);
  const bills = state.notifications.bills;

  return (
    <section className="card">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <h2 className="font-semibold">Bollette luce e gas: ci sono offerte migliori?</h2>
          <p className="text-[0.9em] text-muted">Confronto con tutte le offerte per la casa pubblicate dall&apos;Autorità per l&apos;energia (ARERA), aggiornate ogni giorno.</p>
        </div>
        <button className="btn" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Chiudi" : "Apri"}</button>
      </div>
      {open && (
        <div className="mt-4 flex flex-col gap-4">
          {(["luce", "gas"] as const).map((t) => (
            <BillBox key={t} type={t} bill={bills.find((b) => b.type === t)} />
          ))}
          <p className="text-[0.8em] text-muted">
            Stima della sola parte del venditore (quota fissa e prezzo dell&apos;energia), IVA esclusa: tasse, trasporto e oneri di sistema sono uguali con qualsiasi venditore. Sconti e bonus esclusi. Prima di cambiare, controlla l&apos;offerta sul sito del venditore o su{" "}
            <a className="underline" href="https://www.ilportaleofferte.it" target="_blank" rel="noopener noreferrer">ilportaleofferte.it</a>.
          </p>
        </div>
      )}
    </section>
  );
}

function BillBox({ type, bill }: { type: "luce" | "gas"; bill?: BillProfile }) {
  const { update } = useHub();
  const [supplier, setSupplier] = useState(bill?.supplier ?? "");
  const [pricing, setPricing] = useState<BillProfile["pricing"]>(bill?.pricing ?? "fisso");
  const [use, setUse] = useState(bill?.annualUse != null ? String(bill.annualUse) : "");
  const [unit, setUnit] = useState(bill?.unitPrice != null ? bill.unitPrice.toLocaleString("it-IT", { maximumFractionDigits: 4 }) : "");
  const [fee, setFee] = useState(bill?.monthlyFee != null ? bill.monthlyFee.toLocaleString("it-IT") : "");
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function check(e: FormEvent) {
    e.preventDefault();
    const n = (s: string) => (s.trim() ? parseAmount(s) : null);
    const profile: BillProfile = {
      id: bill?.id ?? newId(),
      type,
      supplier: supplier.trim(),
      pricing,
      annualUse: n(use),
      unitPrice: n(unit),
      monthlyFee: n(fee),
    };
    update((s) => ({
      ...s,
      notifications: { ...s.notifications, bills: [...s.notifications.bills.filter((b) => b.type !== type), profile] },
    }));
    setBusy(true);
    setErr("");
    try {
      setRes(await getJson<Result>(`/api/energia/offerte?tipo=${type}&consumo=${profile.annualUse ?? DEFAULT_USE[type]}`));
    } catch (er) {
      setErr((er as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const current = bill ? myCost(bill) : null;
  const same = res ? res[bill?.pricing ?? pricing] : [];
  const best = same[0];
  const saving = current != null && best ? current - best.annual : null;
  const u = UNIT[type];

  return (
    <form onSubmit={check} className="rounded-lg border border-line p-3">
      <h3 className="mb-2 font-semibold"><span className="inline-flex items-center gap-1.5">{type === "luce" ? <><Lightbulb size={16} /> Luce</> : <><Flame size={16} /> Gas</>}</span></h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <input className="input" placeholder="Fornitore attuale" value={supplier} onChange={(e) => setSupplier(e.target.value)} aria-label={`Fornitore ${type}`} />
        <select className="input" value={pricing} onChange={(e) => setPricing(e.target.value as BillProfile["pricing"])} aria-label="Tipo di prezzo">
          <option value="fisso">Prezzo fisso</option>
          <option value="variabile">Prezzo variabile ({type === "luce" ? "PUN" : "PSV"} + spread)</option>
        </select>
        <input className="input" inputMode="numeric" placeholder={`Consumo annuo (${u}), es. ${DEFAULT_USE[type]}`} value={use} onChange={(e) => setUse(e.target.value)} aria-label="Consumo annuo" />
        <input
          className="input"
          inputMode="decimal"
          placeholder={pricing === "fisso" ? `Prezzo energia €/${u}, es. 0,12` : `Spread €/${u}, es. 0,015`}
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          aria-label="Prezzo energia"
        />
        <input className="input" inputMode="decimal" placeholder="Quota fissa €/mese, es. 8" value={fee} onChange={(e) => setFee(e.target.value)} aria-label="Quota fissa mensile" />
        <button className="btn btn-primary" disabled={busy}>{busy ? "Controllo…" : "Cerca offerte migliori"}</button>
      </div>
      <p className="mt-1 text-[0.8em] text-muted">
        Consumo annuo, prezzo e quota fissa sono scritti in bolletta (riquadro «Scontrino dell&apos;energia» o dettaglio). Senza prezzo vedi comunque le offerte più economiche.
      </p>
      {err && <p className="mt-2 text-critical" role="alert">{err}</p>}
      {res && (
        <div className="mt-3 flex flex-col gap-2">
          {current != null && (
            <p>
              Oggi spendi circa <strong>{formatEur(current)}</strong> all&apos;anno per la parte del venditore.{" "}
              {saving != null && saving > 20 ? (
                <span>
                  Con l&apos;offerta migliore a prezzo {bill?.pricing} risparmieresti circa <strong>{formatEur(saving)}</strong> all&apos;anno (IVA esclusa).
                </span>
              ) : (
                <span>La tua offerta è già tra le più convenienti.</span>
              )}
            </p>
          )}
          <OfferList title={`Prezzo fisso: le più economiche per ${res.use.toLocaleString("it-IT")} ${u}/anno`} list={res.fisso} current={bill?.pricing === "fisso" ? current : null} />
          <OfferList title={`Prezzo variabile (${type === "luce" ? "PUN" : "PSV"} escluso)`} list={res.variabile} current={bill?.pricing === "variabile" ? current : null} />
          <p className="text-[0.8em] text-muted">Dati ARERA del {new Date(res.date).toLocaleDateString("it-IT")}, {res.total} offerte confrontate.</p>
        </div>
      )}
    </form>
  );
}

function OfferList({ title, list, current }: { title: string; list: Offer[]; current: number | null }) {
  if (!list.length) return null;
  return (
    <div>
      <h4 className="text-[0.95em] font-medium">{title}</h4>
      <ul className="divide-y divide-line">
        {list.map((o) => (
          <li key={o.code + o.site} className="flex items-center gap-3 py-1.5 text-[0.95em]">
            <div className="min-w-0 flex-1">
              <div className="truncate">{o.name}</div>
              <div className="truncate text-[0.85em] text-muted">{o.site} · {o.unit.toLocaleString("it-IT", { maximumFractionDigits: 4 })} €/unità + {formatEur(o.fixed)}/anno fissi</div>
            </div>
            <span className="tabular-nums">{formatEur(o.annual)}/anno</span>
            {current != null && current - o.annual > 20 && <span className="text-[0.85em] tabular-nums text-green-700">−{formatEur(current - o.annual)}</span>}
            {o.url && <a className="btn py-1" href={o.url} target="_blank" rel="noopener noreferrer">Vedi</a>}
          </li>
        ))}
      </ul>
    </div>
  );
}
