"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, FileSpreadsheet, Pencil, Plus, SearchX, SlidersHorizontal, Tags, Trash2, Wallet } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { KINDS, KIND_LABEL, KIND_PLURAL, MONTHS, byCategory, formatEur, inMonth, inYear, isSubCategory, parseAmount, percent, recorded, todayIso, totals } from "@/lib/budget";
import { addTransaction, txnNames, updateTransaction } from "@/lib/payments";
import { NO_FILTER, activeFilters, countLabel, filterNames, filterTxns, isFiltering, type TxnFilter } from "@/lib/txn-filter";
import type { BudgetCategory, Transaction, TxnKind } from "@/lib/types";
import YearChart from "@/components/budget/YearChart";
import CsvTools from "@/components/budget/CsvTools";
import Screen from "@m/ui/Screen";
import Payments from "./Payments";
import Sheet from "@m/ui/Sheet";
import { BarButton, DateRow, Empty, FieldRow, Row, SearchField, Section, Segmented, SelectRow } from "@m/ui/kit";
import { actionSheet, confirm, prompt, SwipeRow, toast } from "@m/ui/overlays";

type View = "mese" | "anno" | "pagamenti" | "categorie";

const SAVE = "#0a84ff"; // risparmi: blu, per non confonderli con le entrate
const TONE: Record<TxnKind, string> = { entrata: "#34c759", spesa: "var(--ios-red)", risparmio: SAVE };

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function Budget() {
  const { state } = useHub();
  const data = state.budget;
  const [view, setView] = useState<View>("mese");
  const [ym, setYm] = useState(() => todayIso().slice(0, 7));
  const [adding, setAdding] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [csv, setCsv] = useState(false);
  const year = Number(ym.slice(0, 4));
  const [y, m] = ym.split("-").map(Number);
  const txns = useMemo(() => (view === "anno" ? inYear(data.transactions, year) : inMonth(data.transactions, ym)), [data.transactions, view, year, ym]);
  const prev = useMemo(() => (view === "anno" ? inYear(data.transactions, year - 1) : inMonth(data.transactions, shiftMonth(ym, -1))), [data.transactions, view, year, ym]);
  const monthly = useMemo(() => MONTHS.map((_, i) => totals(inMonth(data.transactions, `${year}-${String(i + 1).padStart(2, "0")}`))), [data.transactions, year]);
  const t = totals(txns);
  const pt = totals(prev);
  const label = view === "anno" ? String(year) : `${MONTHS[m - 1]} ${y}`;
  const step = view === "anno" ? 12 : 1;

  return (
    <Screen title="Budget" large right={<div className="flex"><BarButton icon={FileSpreadsheet} label="Excel e CSV" onPress={() => setCsv(true)} /><BarButton icon={Plus} label={view === "pagamenti" ? "Nuovo abbonamento o pagamento" : "Nuovo movimento"} onPress={() => (view === "pagamenti" ? setPlanning(true) : setAdding(true))} /></div>}>
      <div className="px-4 pb-4">
        <Segmented value={view} onChange={setView} options={[{ value: "mese", label: "Mese" }, { value: "anno", label: "Anno" }, { value: "pagamenti", label: "Pagamenti" }, { value: "categorie", label: "Categorie" }]} />
      </div>
      {view === "categorie" ? <Categories /> : (
        <>
          <div className="mb-3 flex items-center justify-between px-2">
            <button className="tap p-2 text-tint" aria-label="Periodo precedente" onClick={() => setYm(shiftMonth(ym, -step))}><ChevronLeft /></button>
            <button className="t-title3 font-semibold capitalize" onClick={() => setYm(todayIso().slice(0, 7))}>{label}</button>
            <button className="tap p-2 text-tint" aria-label="Periodo successivo" onClick={() => setYm(shiftMonth(ym, step))}><ChevronRight /></button>
          </div>
          {view === "pagamenti" ? <Payments ym={ym} adding={planning} setAdding={setPlanning} /> : (
          <>
          <div className="m-card mx-4 mb-6 p-4">
            <div className="t-sub text-ios-label2">Saldo</div>
            <div className={`t-large tabular-nums ${t.saldo < 0 ? "text-ios-red" : ""}`}>{formatEur(t.saldo)}</div>
            <div className="mt-3 grid grid-cols-3 gap-2 tabular-nums">
              <Stat label="Entrate" v={formatEur(t.entrate)} p={formatEur(pt.entrate)} color="#34c759" />
              <Stat label="Spese" v={formatEur(t.spese)} p={formatEur(pt.spese)} color="var(--ios-red)" />
              <Stat label="Risparmi" v={formatEur(t.risparmi)} p={formatEur(pt.risparmi)} color={SAVE} />
            </div>
            <div className="mt-2 t-cap text-ios-label2">Sotto: {view === "anno" ? year - 1 : "mese prima"}{t.risparmi > 0 && t.quota !== null ? `. Metti da parte il ${percent(t.quota)} delle entrate.` : ""}</div>
          </div>
          {view === "anno" && <div className="m-card reused mx-4 mb-6 p-3"><YearChart months={monthly} /></div>}
          <Breakdown header="Spese per categoria" rows={byCategory(data, txns, "spesa")} months={view === "anno" ? 12 : 1} limits />
          <Breakdown header="Entrate per categoria" rows={byCategory(data, txns, "entrata")} months={1} />
          <Breakdown header="Risparmi per categoria" rows={byCategory(data, txns, "risparmio")} months={1} color={SAVE} />
          <TxnSections txns={txns} periodLabel={label} onAdd={() => setAdding(true)} />
          </>
          )}
        </>
      )}
      <NewTxnSheet open={adding} onClose={() => setAdding(false)} />
      <Sheet open={csv} onClose={() => setCsv(false)} title="Excel e CSV" left={<button onClick={() => setCsv(false)}>Chiudi</button>}>
        <div className="reused px-4 py-4"><CsvTools periodTxns={txns} periodLabel={label.replace(" ", "-").toLowerCase()} /></div>
      </Sheet>
    </Screen>
  );
}

function Stat({ label, v, p, color }: { label: string; v: string; p: string; color?: string }) {
  return (
    <div>
      <div className="t-cap text-ios-label2">{label}</div>
      <div className="t-headline" style={{ color }}>{v}</div>
      <div className="t-cap2 text-ios-label2">{p}</div>
    </div>
  );
}

function Breakdown({ header, rows, months, limits, color = "#34c759" }: { header: string; rows: { category: BudgetCategory; total: number }[]; months: number; limits?: boolean; color?: string }) {
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => Math.max(r.total, (limits && r.category.monthlyLimit ? r.category.monthlyLimit * months : 0))), 1);
  return (
    <Section header={header}>
      {rows.map(({ category: c, total }) => {
        const lim = limits && c.monthlyLimit ? c.monthlyLimit * months : null;
        const over = lim != null && total > lim;
        return (
          <div key={c.id} className="row flex-col !items-stretch gap-1.5 py-2.5">
            <div className="flex justify-between gap-3">
              <span>{c.name}</span>
              <span className={`tabular-nums ${over ? "text-ios-red font-semibold" : ""}`}>{formatEur(total)}{lim != null && <span className="text-ios-label2 font-normal"> / {formatEur(lim)}</span>}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-ios-fill">
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, (total / (lim ?? max)) * 100)}%`, background: over ? "var(--ios-red)" : limits ? "var(--ios-tint)" : color }} />
            </div>
          </div>
        );
      })}
    </Section>
  );
}

function TxnSections({ txns, periodLabel, onAdd }: { txns: Transaction[]; periodLabel: string; onAdd: () => void }) {
  const { state, update } = useHub();
  const names = new Map(state.budget.categories.map((c) => [c.id, c.name]));
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<{ t: Transaction; n: number } | null>(null); // n: ogni apertura riparte dai dati salvati
  const [editOpen, setEditOpen] = useState(false);
  const edit = (t: Transaction) => { setEditing((e) => ({ t, n: (e?.n ?? 0) + 1 })); setEditOpen(true); };
  const [filter, setFilter] = useState<TxnFilter>(NO_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const filtering = isFiltering(filter);
  const active = activeFilters(filter);
  const sorted = filterTxns(state.budget, txns, filter);
  const sum = totals(sorted);
  const shown = all ? sorted : sorted.slice(0, 40);
  const days = new Map<string, Transaction[]>();
  for (const t of shown) days.set(t.date, [...(days.get(t.date) ?? []), t]);
  const remove = (id: string) => {
    update((s) => ({ ...s, budget: { ...s.budget, transactions: s.budget.transactions.filter((t) => t.id !== id) } }));
    toast("Movimento eliminato", Trash2);
  };
  if (!state.budget.transactions.length) return <Section header="Movimenti"><div className="row-wrap"><Empty icon={Wallet} title="Nessun movimento" text="Registra spese, entrate e risparmi per vedere il bilancio." action={<button className="btn-tinted" onClick={onAdd}><Plus size={16} /> Aggiungi</button>} /></div></Section>;
  const today = todayIso();
  return (
    <>
      <div className="mb-3 flex items-center gap-1 px-4" role="search" aria-label="Filtra i movimenti">
        <div className="min-w-0 flex-1"><SearchField value={filter.q} onChange={(q) => setFilter((f) => ({ ...f, q }))} placeholder="Cerca nei movimenti" /></div>
        <BarButton icon={SlidersHorizontal} label={active ? `Filtri: ${active} attivi` : "Filtri"} badge={active || undefined} onPress={() => setFilterOpen(true)} />
      </div>
      {filtering && sorted.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-x-3 px-8 t-sub tabular-nums" role="status">
          <span className="text-ios-label2">{countLabel(sorted.length)}</span>
          {sum.entrate > 0 && <span style={{ color: TONE.entrata }}>+{formatEur(sum.entrate)}</span>}
          {sum.spese > 0 && <span style={{ color: TONE.spesa }}>−{formatEur(sum.spese)}</span>}
          {sum.risparmi > 0 && <span style={{ color: TONE.risparmio }}>−{formatEur(sum.risparmi)}</span>}
        </div>
      )}
      {!sorted.length && (
        <Section><div className="row-wrap">{filtering
          ? <Empty icon={SearchX} title="Nessun risultato" text="Nessun movimento con questi filtri." action={<button className="btn-tinted" onClick={() => setFilter(NO_FILTER)}>Togli i filtri</button>} />
          : <Empty icon={Wallet} title="Nessun movimento" text="Niente in questo periodo." action={<button className="btn-tinted" onClick={onAdd}><Plus size={16} /> Aggiungi</button>} />}</div></Section>
      )}
      {[...days].map(([d, list]) => (
        <Section key={d} header={`${new Date(d + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", ...(d.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) })}${d > today ? " · in programma" : ""}`}>
          {list.map((t) => (
            <SwipeRow key={t.id} right={[{ label: "Modifica", color: "var(--ios-gray)", icon: Pencil, onPress: () => edit(t) }, { label: "Elimina", color: "var(--ios-red)", icon: Trash2, onPress: () => remove(t.id) }]}>
              <Row onPress={() => edit(t)} title={t.name || (names.get(t.categoryId) ?? "Senza categoria")} subtitle={[t.name && (names.get(t.categoryId) ?? "Senza categoria"), t.kind === "risparmio" && "Risparmio", t.note].filter(Boolean).join(" · ") || undefined}
                value={<span className="tabular-nums font-medium" style={{ color: TONE[t.kind] }}>{t.kind === "entrata" ? "+" : "−"}{formatEur(t.amount)}</span>} />
            </SwipeRow>
          ))}
        </Section>
      ))}
      {sorted.length > 40 && <div className="mb-6 text-center"><button className="btn-plain" onClick={() => setAll((v) => !v)}>{all ? "Mostra meno" : `Mostra tutti (${sorted.length})`}</button></div>}
      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} f={filter} onChange={setFilter} periodLabel={periodLabel} names={filterOpen ? filterNames(state.budget, txns, filter) : []} count={sorted.length} />
      {editing && <NewTxnSheet key={editing.n} edit={editing.t} open={editOpen} onClose={() => setEditOpen(false)} />}
    </>
  );
}

const RANGE: TxnFilter["range"][] = ["periodo", "tutto", "date"];

function FilterSheet({ open, onClose, f, onChange, periodLabel, names, count }: { open: boolean; onClose: () => void; f: TxnFilter; onChange: (f: TxnFilter) => void; periodLabel: string; names: string[]; count: number }) {
  const { state } = useHub();
  const set = (p: Partial<TxnFilter>) => onChange({ ...f, ...p });
  const cats = state.budget.categories.filter((c) => !f.kind || c.kind === f.kind);
  return (
    <Sheet open={open} onClose={onClose} title="Filtri" left={<button className="disabled:opacity-40" disabled={!activeFilters(f)} onClick={() => onChange({ ...NO_FILTER, q: f.q })}>Azzera</button>} right={<button className="font-semibold" onClick={onClose}>Fine</button>}>
      <div className="px-4 pb-4 pt-4"><Segmented value={f.kind || "tutti"} onChange={(v) => { const kind = v === "tutti" ? "" : v; set({ kind, name: "", categoryId: kind && state.budget.categories.find((c) => c.id === f.categoryId)?.kind !== kind ? "" : f.categoryId }); }} options={[{ value: "tutti", label: "Tutti" }, ...KINDS.map((k) => ({ value: k, label: KIND_PLURAL[k] }))]} /></div>
      <Section>
        <SelectRow label="Categoria" value={f.categoryId} options={[{ value: "", label: "Tutte" }, ...cats.map((c) => ({ value: c.id, label: c.name }))]} onChange={(categoryId) => set({ categoryId, name: "" })} />
        <SelectRow label="Nome" value={f.name} options={[{ value: "", label: "Tutti" }, ...names.map((n) => ({ value: n, label: n }))]} onChange={(name) => set({ name })} />
        <SelectRow label="Periodo" value={f.range} options={RANGE.map((value) => ({ value, label: value === "periodo" ? `Solo ${periodLabel}` : value === "tutto" ? "Tutti" : "Scegli le date" }))} onChange={(range) => set({ range })} />
        {f.range === "date" && <DateRow label="Dal" value={f.from} onChange={(from) => set({ from })} clearable />}
        {f.range === "date" && <DateRow label="Al" value={f.to} onChange={(to) => set({ to })} clearable />}
      </Section>
      <Section header="Importo" footer={count ? `Trovati: ${countLabel(count)}.` : "Nessun movimento con questi filtri."}>
        <AmountRow label="Da €" value={f.min} onChange={(min) => set({ min })} />
        <AmountRow label="A €" value={f.max} onChange={(max) => set({ max })} />
      </Section>
    </Sheet>
  );
}

/** Importo facoltativo: tiene il testo scritto e passa il numero solo se è valido. */
function AmountRow({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  const [text, setText] = useState(value === null ? "" : String(value).replace(".", ","));
  const parse = (v: string) => { const n = v.trim() ? parseAmount(v) : NaN; return Number.isFinite(n) && n >= 0 ? n : null; };
  const shown = value === null && parse(text) !== null ? "" : text; // «Azzera»
  return <FieldRow label={label} value={shown} inputMode="decimal" placeholder="Qualsiasi" onChange={(v) => { setText(v); onChange(parse(v)); }} />;
}

const REMIND = [{ value: "-1", label: "Mai" }, { value: "0", label: "Il giorno stesso" }, { value: "1", label: "1 giorno prima" }, { value: "3", label: "3 giorni prima" }, { value: "7", label: "1 settimana prima" }];

/** Nuovo movimento o, con `edit`, modifica di uno esistente. */
export function NewTxnSheet({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Transaction }) {
  const { state, update } = useHub();
  const [kind, setKind] = useState<TxnKind>(edit?.kind ?? "spesa");
  const [date, setDate] = useState(edit?.date ?? todayIso());
  const [amount, setAmount] = useState(edit ? String(edit.amount).replace(".", ",") : "");
  const [note, setNote] = useState(edit?.note ?? "");
  const [cat, setCat] = useState(edit?.categoryId ?? "");
  const [name, setName] = useState(edit?.name ?? "");
  const [remind, setRemind] = useState(edit && edit.date > todayIso() ? String(edit.remindDays ?? -1) : "1");
  const cats = state.budget.categories.filter((c) => c.kind === kind);
  const validCat = cats.some((c) => c.id === cat) ? cat : cats[0]?.id ?? "";
  const n = parseAmount(amount);
  const isSub = isSubCategory(cats.find((c) => c.id === validCat));
  const names = txnNames(state, validCat).slice(0, 12);
  const ok = Number.isFinite(n) && n > 0 && (!isSub || !!name.trim());
  const future = date > todayIso();
  function save() {
    if (!ok) return;
    const t: Transaction = { id: edit?.id ?? newId(), date, kind, categoryId: validCat, amount: Math.round(n * 100) / 100, note: note.trim(), ...(name.trim() ? { name: name.trim() } : {}), remindDays: future && remind !== "-1" ? Number(remind) : null };
    update((s) => (edit ? updateTransaction(s, t) : addTransaction(s, t)));
    if (edit) {
      toast("Movimento modificato");
      onClose();
      return;
    }
    toast(recorded(kind));
    setAmount(""); setNote(""); setName(""); setDate(todayIso());
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} title={edit ? "Modifica movimento" : "Nuovo movimento"} left={<button onClick={onClose}>Annulla</button>} right={<button className="font-semibold disabled:opacity-40" disabled={!ok} onClick={save}>{edit ? "Salva" : "Aggiungi"}</button>}>
      <div className="px-4 pb-4 pt-4"><Segmented value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} /></div>
      <div className="mb-6 flex items-baseline justify-center gap-1 px-4">
        <input autoFocus={!edit} inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Importo in euro"
          className={`w-full bg-transparent text-center text-[2.6rem] font-semibold tabular-nums outline-none ${kind === "entrata" ? "text-[#34c759]" : kind === "risparmio" ? "text-[#0a84ff]" : ""}`} />
        <span className="text-[1.6rem] text-ios-label2">€</span>
      </div>
      <Section>
        <SelectRow label="Categoria" value={validCat} options={cats.map((c) => ({ value: c.id, label: c.name }))} onChange={setCat} />
        <input className="row ios-field" placeholder={isSub ? "Nome (es. Netflix)" : "Nome (facoltativo)"} aria-label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
        <DateRow label="Data" value={date} onChange={(v) => setDate(v || todayIso())} />
        <input className="row ios-field" placeholder="Nota (facoltativa)" value={note} onChange={(e) => setNote(e.target.value)} />
      </Section>
      {names.length > 0 && (
        <div className="-mt-5 mb-6 flex flex-wrap gap-2 px-4" role="group" aria-label="Nomi già pronti">
          {names.map((x) => <button key={x} aria-pressed={name === x} onClick={() => setName(x)} className={`tap rounded-full px-3 py-1.5 t-sub ${name === x ? "bg-ios-label text-ios-bg" : "bg-ios-fill"}`}>{x}</button>)}
        </div>
      )}
      {future && (
        <Section footer="Comparirà nelle notifiche e nel calendario.">
          <SelectRow label="Avvisami" value={remind} options={REMIND} onChange={setRemind} />
        </Section>
      )}
    </Sheet>
  );
}

function Categories() {
  const { state, update } = useHub();
  const used = new Set(state.budget.transactions.map((t) => t.categoryId));
  const patch = (id: string, p: Partial<BudgetCategory>) => update((s) => ({ ...s, budget: { ...s.budget, categories: s.budget.categories.map((c) => (c.id === id ? { ...c, ...p } : c)) } }));
  async function add(kind: TxnKind) {
    const name = await prompt({ title: `Nuova categoria di ${KIND_LABEL[kind].toLowerCase()}`, placeholder: "Nome", ok: "Aggiungi" });
    if (name?.trim()) update((s) => ({ ...s, budget: { ...s.budget, categories: [...s.budget.categories, { id: newId(), name: name.trim(), kind, monthlyLimit: null }] } }));
  }
  function edit(c: BudgetCategory) {
    actionSheet({
      title: c.name,
      actions: [
        { label: "Rinomina", onPress: async () => { const v = await prompt({ title: "Rinomina", value: c.name, ok: "Salva" }); if (v?.trim()) patch(c.id, { name: v.trim() }); } },
        ...(c.kind === "spesa" ? [{ label: "Limite mensile", onPress: async () => {
          const v = await prompt({ title: "Limite mensile", message: "In euro. Vuoto per nessun limite.", value: c.monthlyLimit != null ? String(c.monthlyLimit).replace(".", ",") : "", ok: "Salva" });
          if (v == null) return;
          const n = v.trim() ? parseAmount(v) : NaN;
          patch(c.id, { monthlyLimit: Number.isFinite(n) && n > 0 ? n : null });
        } }] : []),
        { label: used.has(c.id) ? "Elimina (usata nei movimenti)" : "Elimina", destructive: true, disabled: used.has(c.id), onPress: async () => {
          if (await confirm({ title: `Eliminare “${c.name}”?`, ok: "Elimina", destructive: true })) update((s) => ({ ...s, budget: { ...s.budget, categories: s.budget.categories.filter((x) => x.id !== c.id) } }));
        } },
      ],
    });
  }
  return (
    <>
      {KINDS.map((k) => (
        <Section key={k} header={KIND_PLURAL[k]} footer={k === "spesa" ? "Tocca una categoria per rinominarla o darle un limite al mese: la barra diventa rossa se lo superi." : undefined}>
          {state.budget.categories.filter((c) => c.kind === k).map((c) => (
            <Row key={c.id} title={c.name} icon={Tags} iconBg={k === "spesa" ? "#ff9500" : k === "risparmio" ? SAVE : "#34c759"} value={c.monthlyLimit ? `${formatEur(c.monthlyLimit)} al mese` : undefined} chevron onPress={() => edit(c)} />
          ))}
          <Row title={<span className="text-tint">Aggiungi categoria</span>} leading={<Plus size={20} className="text-tint" />} onPress={() => add(k)} />
        </Section>
      ))}
    </>
  );
}
