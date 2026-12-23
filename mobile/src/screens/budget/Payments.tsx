"use client";

import { useMemo, useState } from "react";
import { CalendarClock, CircleCheck, Plus, Trash2, Undo2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { iso, parseIso } from "@/lib/agenda";
import { formatEur, parseAmount, todayIso } from "@/lib/budget";
import { SERVICES, TYPE_CATEGORY, doneWord, draftOf, emptyDraft, ended, fromService, monthRange, monthTotals, nextDate, overdue, payColor, payItems, payOccurrence, payType, payments, removePayment, resumePayment, saveDraft, stopPayment, typeKind, unpayOccurrence, yearly, type PayDraft, type PayItem, type PayType } from "@/lib/payments";
import { REMINDS, REPEATS } from "@/components/notifications/DeadlineForm";
import PayMark from "@/components/budget/PayMark";
import type { Deadline, Repeat } from "@/lib/types";
import Sheet from "@m/ui/Sheet";
import { DateRow, Empty, FieldRow, Row, Section, Segmented, SelectRow, ToggleRow } from "@m/ui/kit";
import { actionSheet, confirm, notice, prompt, toast } from "@m/ui/overlays";

const long = (d: string) => parseIso(d).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
const short = (d: string) => parseIso(d).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

/** Calendario di abbonamenti e pagamenti (stessa logica del sito: src/lib/payments.ts). */
export default function Payments({ ym, adding, setAdding }: { ym: string; adding: boolean; setAdding: (v: boolean) => void }) {
  const { state, update } = useHub();
  const today = todayIso();
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<Deadline | null>(null);
  const [first, last] = monthRange(ym);
  const items = useMemo(() => payItems(state, first, last, today), [state, first, last, today]);
  const late = useMemo(() => overdue(state, today), [state, today]);
  const soon = useMemo(() => payItems(state, today, iso(new Date(parseIso(today).getTime() + 30 * 86400000)), today).filter((i) => i.status === "previsto" && !i.discreet), [state, today]);
  const tot = monthTotals(items);
  const day = sel?.startsWith(ym) ? sel : null;
  const mine = payments(state);
  const active = mine.filter((d) => !ended(d, today));
  const over = mine.filter((d) => ended(d, today) && d.repeat !== "no");
  const subsYear = active.filter((d) => payType(d) === "abbonamento").reduce((n, d) => n + yearly(d), 0);

  async function press(i: PayItem) {
    if (!i.deadlineId) return;
    const id = i.deadlineId;
    if (i.status === "pagato") {
      actionSheet({ title: i.title, actions: [{ label: `Non è ancora ${doneWord(i).toLowerCase()}`, icon: Undo2, onPress: () => update((s) => unpayOccurrence(s, id, i.date)) }] });
      return;
    }
    let amount = i.amount;
    if (amount == null) {
      const v = await prompt({ title: i.title, message: "Quanto, in euro?", placeholder: "84,20", ok: "Registra" });
      if (v == null) return;
      amount = parseAmount(v);
      if (!(Number.isFinite(amount) && amount > 0)) return void notice("Importo non valido", "Scrivi per esempio 84,20.");
    } else if (!(await confirm({ title: `${i.title}: ${doneWord(i).toLowerCase()}?`, message: `${formatEur(amount)} vanno nei movimenti del budget.`, ok: doneWord(i) }))) return;
    update((s) => payOccurrence(s, id, i.date, amount));
    toast("Registrato nel budget", CircleCheck);
  }

  const payRow = (i: PayItem, hideDate?: boolean) => (
    <Row key={i.key} multiline title={i.title} leading={<PayMark title={i.title} color={i.color} size={30} />} onPress={i.deadlineId ? () => press(i) : undefined}
      subtitle={[hideDate ? "" : short(i.date), i.status === "pagato" ? doneWord(i) : i.auto ? "Automatico" : i.deadlineId ? (i.income ? "Tocca quando lo ricevi" : i.saving ? "Tocca quando lo versi" : "Tocca quando lo paghi") : "", i.discreet ? "solo se ti riguarda" : ""].filter(Boolean).join(" · ") || undefined}
      value={i.amount != null ? <span className={`tabular-nums font-medium ${i.status === "pagato" ? "" : i.income ? "text-[#34c759]" : "text-ios-label"}`}>{i.income ? "+" : "−"}{formatEur(i.amount)}</span> : undefined} />
  );

  function menu(d: Deadline) {
    const stopped = ended(d, today);
    actionSheet({
      title: d.title,
      actions: [
        ...(stopped ? [{ label: "Riattiva", onPress: () => update((s) => resumePayment(s, d.id)) }] : [{ label: "Modifica", onPress: () => setEdit(d) }]),
        ...(!stopped && (payType(d) === "abbonamento" || payType(d) === "risparmio") && d.repeat !== "no" ? [{ label: payType(d) === "risparmio" ? "Interrotto" : "Disdetto", onPress: () => { update((s) => stopPayment(s, d.id)); toast("Non comparirà più nei prossimi mesi"); } }] : []),
        { label: "Elimina", destructive: true, icon: Trash2, onPress: async () => { if (await confirm({ title: `Eliminare “${d.title}”?`, message: "I pagamenti già registrati restano nel budget.", ok: "Elimina", destructive: true })) update((s) => removePayment(s, d.id)); } },
      ],
    });
  }

  const [y, m] = ym.split("-").map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const dayItems = day ? items.filter((i) => i.date === day) : [];

  return (
    <>
      <div className="m-card mx-4 !mb-4 p-4">
        <div className="t-sub text-ios-label2">Ancora da pagare</div>
        <div className="t-large tabular-nums">{formatEur(tot.due)}</div>
        <div className="mt-3 grid grid-cols-2 gap-2 tabular-nums">
          <div><div className="t-cap text-ios-label2">Già pagato</div><div className="t-headline">{formatEur(tot.paid)}</div></div>
          <div><div className="t-cap text-ios-label2">Abbonamenti al mese</div><div className="t-headline">{formatEur(subsYear / 12)}</div></div>
        </div>
        {tot.saved + tot.toSave > 0 && <div className="mt-2 t-cap text-ios-label2">Risparmi del mese: {formatEur(tot.saved + tot.toSave)}</div>}
        {tot.unknown > 0 && <div className="mt-2 t-cap text-ios-label2">Più {tot.unknown} senza importo</div>}
      </div>

      <div className="m-card mx-4 !mb-6 px-1 py-2">
        <div className="grid grid-cols-7 pb-1">{["L", "M", "M", "G", "V", "S", "D"].map((d, i) => <span key={i} className="text-center t-cap2 font-semibold text-ios-label2">{d}</span>)}</div>
        <div className="grid grid-cols-7">
          {Array.from({ length: count }, (_, n) => {
            const k = `${ym}-${String(n + 1).padStart(2, "0")}`;
            const list = items.filter((i) => i.date === k);
            const on = k === day, isT = k === today;
            return (
              <button key={k} onClick={() => setSel(on ? null : k)} style={n === 0 ? { gridColumnStart: lead + 1 } : undefined} className="flex h-[58px] flex-col items-center pt-1" aria-pressed={on} aria-label={`${long(k)}${list.length ? `: ${list.map((i) => i.title).join(", ")}` : ""}`}>
                <span className={`flex h-[28px] w-[28px] items-center justify-center rounded-full text-[1rem] ${on ? (isT ? "bg-ios-red font-semibold text-white" : "bg-ios-label font-semibold text-ios-bg") : isT ? "font-semibold text-ios-red" : ""}`}>{n + 1}</span>
                <span className="mt-1 flex gap-[2px]">
                  {list.slice(0, 2).map((i) => <span key={i.key} className={i.status === "pagato" || i.discreet ? "opacity-45" : ""}><PayMark title={i.title} color={i.color} size={17} /></span>)}
                  {list.length > 2 && <span className="t-cap2 text-ios-label2">+{list.length - 2}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {late.length > 0 && <Section header={<span className="text-ios-red">Già scaduti</span>}>{late.map((i) => payRow(i))}</Section>}
      {day ? (
        <Section header={long(day)} footer={dayItems.length ? undefined : "Nessun pagamento in questo giorno."}>{dayItems.map((i) => payRow(i, true))}</Section>
      ) : soon.length > 0 ? (
        <Section header="Prossimi 30 giorni">{soon.map((i) => payRow(i))}</Section>
      ) : null}

      {mine.length === 0 && <Section header="I tuoi pagamenti"><Empty icon={CalendarClock} title="Ancora nessuno" text="Aggiungi abbonamenti, bollette e rate: ti avviso prima di ogni pagamento." action={<button className="btn-tinted" onClick={() => setAdding(true)}><Plus size={16} /> Aggiungi</button>} /></Section>}
      {([["abbonamento", "Abbonamenti"], ["pagamento", "Pagamenti e rate"], ["risparmio", "Risparmi"], ["entrata", "Entrate"]] as [PayType, string][]).map(([k, label]) => {
        const l = active.filter((d) => payType(d) === k).sort((a, b) => yearly(b) - yearly(a));
        return l.length ? (
          <Section key={k} header={label} footer={k === "abbonamento" && subsYear ? `In un anno: ${formatEur(subsYear)}` : undefined}>
            {l.map((d) => {
              const next = nextDate(d, today);
              return <Row key={d.id} title={d.title} leading={<PayMark title={d.title} color={payColor(d)} size={30} />} subtitle={[REPEATS.find(([v]) => v === d.repeat)?.[1], next && `prossimo ${short(next)}`].filter(Boolean).join(" · ")} value={d.amount != null ? formatEur(d.amount) : "Variabile"} chevron onPress={() => menu(d)} />;
            })}
          </Section>
        ) : null;
      })}
      {over.length > 0 && <Section header="Terminati">{over.map((d) => <Row key={d.id} title={d.title} leading={<PayMark title={d.title} color={payColor(d)} size={30} />} subtitle={`Dal ${short(d.until!)}`} chevron onPress={() => menu(d)} />)}</Section>}

      <PlanSheet key={edit?.id ?? "nuovo"} open={adding || !!edit} edit={edit ?? undefined} onClose={() => { setAdding(false); setEdit(null); }} />
    </>
  );
}

function PlanSheet({ open, edit, onClose }: { open: boolean; edit?: Deadline; onClose: () => void }) {
  const { state, update } = useHub();
  const [f, setF] = useState<PayDraft>(() => (edit ? draftOf(state, edit) : emptyDraft()));
  const [amount, setAmount] = useState(edit?.amount != null ? String(edit.amount).replace(".", ",") : "");
  const set = (p: Partial<PayDraft>) => setF((x) => ({ ...x, ...p }));
  const cats = state.budget.categories.filter((c) => c.kind === typeKind(f.type));
  const cat = cats.some((c) => c.id === f.categoryId) ? f.categoryId : cats[0]?.id ?? "";
  const a = amount.trim() ? parseAmount(amount) : null;
  const ok = !!f.title.trim() && !!f.date && (a === null || (Number.isFinite(a) && a > 0)) && (!f.until || f.until >= f.date);
  function save() {
    if (!ok) return;
    update((s) => saveDraft(s, { ...f, amount: a, categoryId: cat }, edit));
    toast(edit ? "Salvato" : "Aggiunto al calendario", CircleCheck);
    if (!edit) { setF(emptyDraft()); setAmount(""); }
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} title={edit ? "Modifica" : "Nuovo pagamento"} left={<button onClick={onClose}>Annulla</button>} right={<button className="font-semibold disabled:opacity-40" disabled={!ok} onClick={save}>{edit ? "Salva" : "Aggiungi"}</button>}>
      <div className="px-4 pb-4 pt-4"><Segmented value={f.type} onChange={(type) => set({ type, categoryId: TYPE_CATEGORY[type] })} options={[{ value: "abbonamento", label: "Abbonamento" }, { value: "pagamento", label: "Pagamento" }, { value: "risparmio", label: "Risparmio" }, { value: "entrata", label: "Entrata" }]} /></div>
      {!edit && f.type !== "entrata" && (
        <div className="mb-5 flex flex-wrap gap-2 px-4" role="group" aria-label="Scelte già pronte">
          {SERVICES.filter((x) => x.type === f.type).map((x) => (
            <button key={x.name} aria-pressed={f.title === x.name} onClick={() => setF((p) => fromService(x, p))} className={`tap inline-flex items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-3 t-sub ${f.title === x.name ? "bg-ios-label text-ios-bg" : "bg-ios-fill"}`}><PayMark title={x.name} color={x.color} size={22} />{x.name}</button>
          ))}
        </div>
      )}
      <Section footer={f.date < todayIso() && f.repeat !== "no" ? "Le volte già passate risultano pagate, ma non le aggiungo ai movimenti." : "Lascia vuoto l'importo se cambia ogni volta, come le bollette."}>
        <FieldRow label="Nome" value={f.title} onChange={(title) => set({ title })} placeholder="Es. Netflix" />
        <FieldRow label="Importo €" value={amount} onChange={setAmount} inputMode="decimal" placeholder="Variabile" />
        <DateRow label={f.type === "entrata" ? "Prossimo incasso" : f.type === "risparmio" ? "Prossimo versamento" : "Prossimo pagamento"} value={f.date} onChange={(v) => set({ date: v || todayIso() })} />
        <SelectRow<Repeat> label="Si ripete" value={f.repeat} options={REPEATS.map(([value, label]) => ({ value, label }))} onChange={(repeat) => set({ repeat })} />
        {f.repeat !== "no" && <DateRow label="Ultima volta" value={f.until} onChange={(until) => set({ until })} clearable />}
      </Section>
      <Section footer={a ? "Il giorno dopo lo registro da solo nei movimenti." : "Per registrarlo da solo serve un importo fisso."}>
        <ToggleRow title={f.type === "entrata" ? "Accredito automatico" : f.type === "risparmio" ? "Versamento automatico" : "Addebito automatico"} checked={f.auto && !!a} onChange={(auto) => a && set({ auto })} />
        <SelectRow label="Avvisami" value={String(f.remindDays)} options={REMINDS.map(([v, label]) => ({ value: String(v), label }))} onChange={(v) => set({ remindDays: Number(v) })} />
        <SelectRow label="Categoria" value={cat} options={cats.map((c) => ({ value: c.id, label: c.name }))} onChange={(categoryId) => set({ categoryId })} />
      </Section>
    </Sheet>
  );
}
