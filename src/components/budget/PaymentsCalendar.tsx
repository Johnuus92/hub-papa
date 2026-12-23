"use client";

import { useMemo, useState } from "react";
import { Check, Plus, RefreshCw, TriangleAlert, Undo2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { iso, parseIso } from "@/lib/agenda";
import { MONTHS, formatEur, parseAmount, todayIso } from "@/lib/budget";
import { doneWord, ended, monthRange, monthTotals, nextDate, overdue, payColor, payItems, payOccurrence, payType, payments, resumePayment, stopPayment, unpayOccurrence, yearly, type PayItem, type PayType } from "@/lib/payments";
import { REPEATS } from "@/components/notifications/DeadlineForm";
import type { Deadline } from "@/lib/types";
import PayMark from "./PayMark";
import PaymentForm from "./PaymentForm";

const WEEKDAYS = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];
const dayLong = (d: string) => parseIso(d).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
const dayShort = (d: string) => parseIso(d).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
const signed = (i: PayItem) => (i.amount == null ? "" : `${i.income ? "+" : "−"}${formatEur(i.amount)}`);

export default function PaymentsCalendar({ ym }: { ym: string }) {
  const { state } = useHub();
  const today = todayIso();
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState<{ edit?: Deadline; date?: string } | null>(null);

  const [first, last] = monthRange(ym);
  const month = Number(ym.slice(5)) - 1;
  const items = useMemo(() => payItems(state, first, last, today), [state, first, last, today]);
  const late = useMemo(() => overdue(state, today), [state, today]);
  const soon = useMemo(() => payItems(state, today, iso(new Date(parseIso(today).getTime() + 30 * 86400000)), today).filter((i) => i.status === "previsto" && !i.discreet), [state, today]);
  const tot = monthTotals(items);
  const mine = payments(state);
  const subsYear = mine.filter((d) => payType(d) === "abbonamento" && !ended(d, today)).reduce((n, d) => n + yearly(d), 0);
  const day = sel && sel.startsWith(ym) ? sel : null;
  const dayItems = day ? items.filter((i) => i.date === day) : [];

  const tiles = [
    { label: `Da pagare a ${MONTHS[month].toLowerCase()}`, value: formatEur(tot.due), hint: [tot.toSave && `più ${formatEur(tot.toSave)} da mettere da parte`, tot.unknown && `più ${tot.unknown} senza importo`].filter(Boolean).join(", ") },
    { label: "Già pagato", value: formatEur(tot.paid), hint: tot.saved ? `più ${formatEur(tot.saved)} messi da parte` : "" },
    { label: "Entrate del mese", value: formatEur(tot.income), hint: "" },
    { label: "I tuoi abbonamenti", value: `${formatEur(subsYear / 12)} al mese`, hint: subsYear ? `${formatEur(subsYear)} all'anno` : "" },
  ];

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.label} className="card py-4">
            <div className="text-muted">{x.label}</div>
            <div className="text-[1.4em] font-semibold tabular-nums">{x.value}</div>
            {x.hint && <div className="text-[0.85em] text-muted tabular-nums">{x.hint}</div>}
          </div>
        ))}
      </div>

      {form ? (
        <section className="card">
          <h2 className="mb-3 text-[1.15em] font-semibold">{form.edit ? `Modifica «${form.edit.title}»` : "Nuovo abbonamento o pagamento"}</h2>
          <PaymentForm key={form.edit?.id ?? form.date ?? "nuovo"} edit={form.edit} date={form.date} onDone={() => setForm(null)} />
        </section>
      ) : (
        <button className="btn btn-primary self-start" onClick={() => setForm({ date: day && day >= today ? day : undefined })}><Plus size={18} aria-hidden /> Aggiungi abbonamento o pagamento</button>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="card" aria-label="Calendario dei pagamenti">
          <MonthGrid ym={ym} items={items} today={today} selected={day} onSelect={(d) => setSel(d === day ? null : d)} />
        </section>
        <div className="flex flex-col gap-5">
          {late.length > 0 && (
            <section className="card">
              <h2 className="mb-1 font-semibold text-critical"><TriangleAlert size={16} className="mr-1 inline align-[-2px]" aria-hidden />Da pagare, già scaduti</h2>
              <PayList items={late} />
            </section>
          )}
          {day ? (
            <section className="card">
              <h2 className="mb-1 font-semibold first-letter:uppercase">{dayLong(day)}</h2>
              {dayItems.length ? <PayList items={dayItems} hideDate /> : <p className="text-muted">Nessun pagamento in questo giorno.</p>}
            </section>
          ) : (
            <section className="card">
              <h2 className="mb-1 font-semibold">Prossimi 30 giorni</h2>
              {soon.length ? <PayList items={soon} /> : <p className="text-muted">Niente in arrivo. Aggiungi un abbonamento o una bolletta e lo vedrai qui e nel calendario.</p>}
            </section>
          )}
        </div>
      </div>

      {mine.length > 0 && <Plans list={mine} today={today} onEdit={(d) => { setForm({ edit: d }); document.querySelector('[role="tablist"][aria-label="Vista"]')?.scrollIntoView({ behavior: "smooth" }); }} />}
    </>
  );
}

function MonthGrid({ ym, items, today, selected, onSelect }: { ym: string; items: PayItem[]; today: string; selected: string | null; onSelect: (d: string) => void }) {
  const [y, m] = ym.split("-").map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const days = Array.from({ length: count }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`);
  return (
    <>
      <div className="mb-1 grid grid-cols-7 text-center text-[0.85em] text-muted">{WEEKDAYS.map((w) => <div key={w}>{w}</div>)}</div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((d, n) => {
          const list = items.filter((i) => i.date === d);
          const out = list.reduce((s, i) => s + (i.income ? 0 : i.amount ?? 0), 0);
          const label = `${dayLong(d)}: ${list.length ? list.map((i) => `${i.title} ${signed(i)}${i.status === "pagato" ? ` ${doneWord(i).toLowerCase()}` : ""}`).join(", ") : "nessun pagamento"}`;
          return (
            <button key={d} onClick={() => onSelect(d)} aria-label={label} aria-pressed={selected === d} style={n === 0 ? { gridColumnStart: lead + 1 } : undefined}
              className={`flex min-h-[6.6rem] min-w-0 flex-col gap-1 rounded-xl border p-1.5 text-left transition-colors ${selected === d ? "border-primary bg-primary/10" : "border-line bg-background hover:bg-hover"}`}>
              <span className={`flex h-6 min-w-6 items-center justify-center self-start rounded-full px-1 text-[0.85em] tabular-nums ${d === today ? "bg-primary font-semibold text-primary-fg" : d < today ? "text-muted" : ""}`}>{n + 1}</span>
              {list.slice(0, list.length > 2 ? 1 : 2).map((i) => (
                <span key={i.key} className={`flex w-full min-w-0 items-center gap-1 text-[0.78em] leading-tight ${i.status === "pagato" ? "text-muted" : ""} ${i.discreet ? "italic text-muted" : ""}`}>
                  <PayMark title={i.title} color={i.color} size={17} />
                  <span className="truncate">{i.title}</span>
                  {i.status === "pagato" && <Check size={13} className="ml-auto shrink-0" aria-hidden />}
                </span>
              ))}
              {list.length > 2 && <span className="text-[0.75em] text-muted">altri {list.length - 1}</span>}
              {out > 0 && <span className={`mt-auto self-end text-[0.8em] font-semibold tabular-nums ${list.some((i) => i.status === "scaduto" && !i.discreet) ? "text-critical" : ""}`}>{formatEur(out)}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}

function PayList({ items, hideDate }: { items: PayItem[]; hideDate?: boolean }) {
  return <ul className="flex flex-col divide-y divide-line">{items.map((i) => <PayRow key={i.key} i={i} hideDate={hideDate} />)}</ul>;
}

function PayRow({ i, hideDate }: { i: PayItem; hideDate?: boolean }) {
  const { update } = useHub();
  const [asking, setAsking] = useState(false);
  const [amount, setAmount] = useState("");
  const [bad, setBad] = useState(false);
  const paid = i.status === "pagato";
  const pay = () => {
    if (i.amount != null) return update((s) => payOccurrence(s, i.deadlineId!, i.date));
    if (!asking) return setAsking(true);
    const a = parseAmount(amount);
    if (!(Number.isFinite(a) && a > 0)) return setBad(true);
    update((s) => payOccurrence(s, i.deadlineId!, i.date, a));
    setAsking(false);
  };
  const info = [hideDate ? "" : dayShort(i.date), paid ? doneWord(i).toLowerCase() : i.auto ? `${i.income ? "accredito" : i.saving ? "versamento" : "addebito"} automatico` : "", i.discreet ? "solo se ti riguarda" : "", i.source !== "scadenza" ? i.note : ""].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5">
      <PayMark title={i.title} color={i.color} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{i.title}</div>
        <div className="text-[0.85em] text-muted">{info}</div>
      </div>
      <span className={`font-semibold tabular-nums ${paid ? "text-muted" : ""}`}>{signed(i)}</span>
      {i.deadlineId && (paid ? (
        <button className="btn-icon" onClick={() => update((s) => unpayOccurrence(s, i.deadlineId!, i.date))} aria-label={`Annulla: ${i.title} non è ancora ${doneWord(i).toLowerCase()}`} title={`Annulla «${doneWord(i)}»`}><Undo2 size={15} aria-hidden /></button>
      ) : !asking && (
        <button className="btn py-1" onClick={pay} title="Lo registra nei movimenti del budget">{doneWord(i)}</button>
      ))}
      {asking && !paid && (
        <form className="flex w-full items-center gap-2" onSubmit={(e) => { e.preventDefault(); pay(); }}>
          <input autoFocus className="input min-w-0 flex-1 text-right" inputMode="decimal" placeholder="Quanto? Es. 84,20" value={amount} onChange={(e) => { setAmount(e.target.value); setBad(false); }} aria-label="Importo in euro" aria-invalid={bad} />
          <button className="btn btn-primary py-1.5">Registra</button>
          <button type="button" className="btn py-1.5" onClick={() => setAsking(false)}>Annulla</button>
          {bad && <span className="sr-only" role="alert">Importo non valido</span>}
        </form>
      )}
    </li>
  );
}

const GROUPS: [PayType, string][] = [["abbonamento", "Abbonamenti"], ["pagamento", "Pagamenti e rate"], ["risparmio", "Risparmi"], ["entrata", "Entrate"]];

function Plans({ list, today, onEdit }: { list: Deadline[]; today: string; onEdit: (d: Deadline) => void }) {
  const { update } = useHub();
  const active = list.filter((d) => !ended(d, today));
  const over = list.filter((d) => ended(d, today) && d.repeat !== "no");
  const row = (d: Deadline, stopped?: boolean) => {
    const next = nextDate(d, today);
    return (
      <li key={d.id} className="flex flex-wrap items-center gap-3 py-2.5 sm:flex-nowrap">
        <PayMark title={d.title} color={payColor(d)} />
        <div className="min-w-0 flex-1 basis-40">
          <div className="truncate font-medium">{d.title}</div>
          <div className="text-[0.85em] text-muted">
            {stopped ? `Terminato il ${parseIso(d.until!).toLocaleDateString("it-IT")}` : [REPEATS.find(([v]) => v === d.repeat)?.[1], next && `prossimo ${dayShort(next)}`, d.until && `fino al ${parseIso(d.until).toLocaleDateString("it-IT")}`].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <div className="font-semibold">{d.amount != null ? formatEur(d.amount) : "Variabile"}</div>
          {!stopped && d.amount != null && d.repeat !== "no" && d.repeat !== "annuale" && <div className="text-[0.8em] text-muted">{formatEur(yearly(d))} all&apos;anno</div>}
        </div>
        {stopped ? <button className="btn py-1" onClick={() => update((s) => resumePayment(s, d.id))}>Riattiva</button> : (
          <div className="flex shrink-0 gap-1.5">
            <button className="btn px-3 py-1" onClick={() => onEdit(d)}>Modifica</button>
            {(payType(d) === "abbonamento" || payType(d) === "risparmio") && d.repeat !== "no" && <button className="btn px-3 py-1" onClick={() => update((s) => stopPayment(s, d.id))} title="Non compare più nei prossimi mesi; lo storico resta">{payType(d) === "risparmio" ? "Interrotto" : "Disdetto"}</button>}
          </div>
        )}
      </li>
    );
  };
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      {GROUPS.map(([k, label]) => {
        const l = active.filter((d) => payType(d) === k).sort((a, b) => yearly(b) - yearly(a));
        if (!l.length) return null;
        return (
          <section key={k} className="card">
            <h2 className="mb-1 flex items-center gap-2 text-[1.15em] font-semibold">{k === "abbonamento" && <RefreshCw size={17} aria-hidden />}{label}</h2>
            <ul className="flex flex-col divide-y divide-line">{l.map((d) => row(d))}</ul>
          </section>
        );
      })}
      {over.length > 0 && (
        <section className="card">
          <h2 className="mb-1 text-[1.15em] font-semibold">Terminati</h2>
          <ul className="flex flex-col divide-y divide-line">{over.map((d) => row(d, true))}</ul>
        </section>
      )}
    </div>
  );
}
