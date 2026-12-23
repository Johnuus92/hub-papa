"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { parseAmount, todayIso } from "@/lib/budget";
import { COLORS, SERVICES, TYPE_CATEGORY, draftOf, emptyDraft, fromService, removePayment, saveDraft, typeKind, type PayDraft, type PayType } from "@/lib/payments";
import { REMINDS, REPEATS } from "@/components/notifications/DeadlineForm";
import type { Deadline, Repeat } from "@/lib/types";
import PayMark from "./PayMark";

const TYPES: [PayType, string][] = [["abbonamento", "Abbonamento"], ["pagamento", "Pagamento o rata"], ["risparmio", "Risparmio"], ["entrata", "Entrata fissa"]];

export default function PaymentForm({ edit, date, onDone }: { edit?: Deadline; date?: string; onDone: () => void }) {
  const { state, update } = useHub();
  const [f, setF] = useState<PayDraft>(() => (edit ? draftOf(state, edit) : { ...emptyDraft(), ...(date ? { date } : {}) }));
  const [amount, setAmount] = useState(edit?.amount != null ? String(edit.amount).replace(".", ",") : "");
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  const set = (p: Partial<PayDraft>) => setF((x) => ({ ...x, ...p }));
  const cats = state.budget.categories.filter((c) => c.kind === typeKind(f.type));
  const cat = cats.some((c) => c.id === f.categoryId) ? f.categoryId : cats[0]?.id ?? "";

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.title.trim()) return setErr("Scrivi il nome, per esempio «Netflix».");
    const a = amount.trim() ? parseAmount(amount) : null;
    if (a !== null && !(Number.isFinite(a) && a > 0)) return setErr("Importo non valido: scrivi per esempio 12,99.");
    if (f.until && f.until < f.date) return setErr("L'ultimo pagamento viene prima del prossimo: controlla le date.");
    update((s) => saveDraft(s, { ...f, amount: a, categoryId: cat }, edit));
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {!edit && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Scelte già pronte">
          {SERVICES.map((x) => (
            <button key={x.name} type="button" aria-pressed={f.title === x.name} onClick={() => setF((p) => fromService(x, p))} className={`chip inline-flex items-center gap-1.5 pl-1.5 ${f.title === x.name ? "chip-active" : ""}`}>
              <PayMark title={x.name} color={x.color} size={20} />{x.name}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo">
        {TYPES.map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={f.type === k} className={`chip ${f.type === k ? "chip-active" : ""}`} onClick={() => set({ type: k, categoryId: TYPE_CATEGORY[k], color: Object.values(COLORS).includes(f.color) ? COLORS[k] : f.color })}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nome"><input className="input w-full" placeholder="Es. Netflix, mutuo, palestra" value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Importo in euro"><input className="input w-full text-right tabular-nums" inputMode="decimal" placeholder="Vuoto se cambia ogni volta" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label={f.type === "entrata" ? "Prossimo incasso" : f.type === "risparmio" ? "Prossimo versamento" : "Prossimo pagamento"}><input type="date" required className="input w-full" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Si ripete">
          <select className="input w-full" value={f.repeat} onChange={(e) => set({ repeat: e.target.value as Repeat })}>{REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        <Field label="Avvisami">
          <select className="input w-full" value={f.remindDays} onChange={(e) => set({ remindDays: Number(e.target.value) })}>{REMINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        <Field label="Categoria del budget">
          <select className="input w-full" value={cat} onChange={(e) => set({ categoryId: e.target.value })}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </Field>
        {f.repeat !== "no" && <Field label="Ultima volta (facoltativo)"><input type="date" className="input w-full" value={f.until} onChange={(e) => set({ until: e.target.value })} /></Field>}
        <Field label="Nota (facoltativa)"><input className="input w-full" value={f.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      </div>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1.5 h-4 w-4 accent-[var(--primary)]" checked={f.auto && !!amount.trim()} disabled={!amount.trim()} onChange={(e) => set({ auto: e.target.checked })} />
        <span>
          {f.type === "entrata" ? "Accredito automatico" : f.type === "risparmio" ? "Versamento automatico" : "Addebito automatico"}
          <span className="block text-[0.85em] text-muted">{amount.trim() ? `Il giorno dopo lo registro da solo nei movimenti. Senza spunta, premi tu «${f.type === "entrata" ? "Ricevuto" : f.type === "risparmio" ? "Versato" : "Pagato"}».` : "Serve un importo fisso."}</span>
        </span>
      </label>
      {f.date < todayIso() && f.repeat !== "no" && <p className="text-[0.9em] text-muted">Le volte già passate risultano pagate, ma non le aggiungo ai movimenti.</p>}
      {err && <p className="text-critical" role="alert">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary">{edit ? "Salva" : "Aggiungi al calendario"}</button>
        <button type="button" className="btn" onClick={onDone}>Annulla</button>
        {edit && <button type="button" className="btn ml-auto text-critical" onClick={() => { if (!sure) return setSure(true); update((s) => removePayment(s, edit.id)); onDone(); }}>{sure ? "Sicuro? Elimina" : "Elimina"}</button>}
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1"><span className="text-[0.85em] text-muted">{label}</span>{children}</label>;
}
