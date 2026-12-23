"use client";

import Link from "next/link";
import { AlarmClock, CalendarClock, Headphones, Landmark, type LucideIcon, Package, Repeat, SquarePlay, TriangleAlert, Wallet } from "lucide-react";
import { useState } from "react";
import { useHub } from "@/lib/store";
import { formatEur } from "@/lib/budget";
import { timeAgo } from "@/lib/fetcher";
import { isDue, parseIso, type AgendaItem } from "@/lib/agenda";
import { useNotifications } from "./useNotifications";
import DeadlineForm, { REPEATS } from "./DeadlineForm";
import CasaFisco from "./CasaFisco";
import { markParcelReceived } from "@/lib/shipments";
import { completeTask } from "@/lib/work";
import { payOccurrence } from "@/lib/payments";

const ICON: Record<AgendaItem["source"], LucideIcon> = { scadenza: CalendarClock, budget: Wallet, cedola: Landmark, promemoria: AlarmClock };

function when(date: string, time: string) {
  const d = parseIso(date);
  const days = Math.round((d.getTime() - parseIso(new Date().toISOString().slice(0, 10)).getTime()) / 86400000);
  const rel = days === 0 ? "oggi" : days === 1 ? "domani" : days === -1 ? "ieri" : days > 0 ? `tra ${days} giorni` : `${-days} giorni fa`;
  return `${d.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}${time ? ` ${time}` : ""} · ${rel}`;
}

export default function NotificationsPage() {
  const { state, update } = useHub();
  const { groups, media, parcels } = useNotifications();
  const [editing, setEditing] = useState<string | null>(null);
  const [tab, setTab] = useState<"avvisi" | "scadenze" | "casa">("avvisi");

  const dismiss = (key: string) =>
    update((s) => ({ ...s, notifications: { ...s.notifications, dismissed: [...s.notifications.dismissed, key].slice(-2000) } }));

  const markDone = (it: AgendaItem) =>
    update((s) => {
      if (it.key.startsWith("t:"))
        return { ...s, work: { ...s.work, tasks: s.work.tasks.map((t) => (t.id === it.refId ? completeTask(t, it.date) : t)) } };
      if (it.key.startsWith("s:") && s.notifications.deadlines.some((d) => d.id === it.refId && d.plan)) return payOccurrence(s, it.refId, it.date);
      if (it.key.startsWith("s:"))
        return {
          ...s,
          notifications: {
            ...s.notifications,
            deadlines: s.notifications.deadlines.map((d) => (d.id === it.refId ? { ...d, done: [...d.done, it.date].slice(-200) } : d)),
          },
        };
      return { ...s, notifications: { ...s.notifications, dismissed: [...s.notifications.dismissed, it.key].slice(-2000) } };
    });

  const removeDeadline = (id: string) =>
    update((s) => {
      const d = s.notifications.deadlines.find((x) => x.id === id);
      return {
        ...s,
        notifications: {
          ...s.notifications,
          deadlines: s.notifications.deadlines.filter((x) => x.id !== id),
          presetsRemoved: d?.preset ? [...s.notifications.presetsRemoved, d.preset] : s.notifications.presetsRemoved,
        },
      };
    });

  const empty = groups.every((g) => g.items.length === 0) && media.length === 0 && parcels.length === 0;

  return (
    <div className="page flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Notifiche</h1>
        <div className="flex gap-2" role="tablist">
          <button role="tab" aria-selected={tab === "avvisi"} className={`chip ${tab === "avvisi" ? "chip-active" : ""}`} onClick={() => setTab("avvisi")}>Avvisi</button>
          <button role="tab" aria-selected={tab === "scadenze"} className={`chip ${tab === "scadenze" ? "chip-active" : ""}`} onClick={() => setTab("scadenze")}>Le mie scadenze ({state.notifications.deadlines.filter((d) => !d.preset).length})</button>
          <button role="tab" aria-selected={tab === "casa"} className={`chip ${tab === "casa" ? "chip-active" : ""}`} onClick={() => setTab("casa")}>Casa e fisco</button>
        </div>
      </header>

      {tab !== "casa" && (
        <section className="card">
          <h2 className="mb-3 text-[1.15em] font-semibold">Aggiungi scadenza o promemoria</h2>
          <DeadlineForm />
        </section>
      )}

      {tab === "casa" && <CasaFisco onRemove={removeDeadline} />}

      {tab === "avvisi" && (
        <>
          {empty && <p className="text-muted">Nessun avviso. Le scadenze, le cedole dei tuoi titoli, i pacchi in arrivo e le nuove puntate dei podcast compariranno qui.</p>}
          {parcels.length > 0 && (
            <section className="card">
              <h2 className="mb-2 font-semibold">Pacchi</h2>
              <ul className="flex flex-col divide-y divide-line">
                {parcels.map((p) => (
                  <li key={p.nKey} className="flex items-center gap-3 py-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-hover text-muted"><Package size={17} aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">
                        {p.merchant || p.title}
                        <span className={`ml-2 rounded px-1.5 py-0.5 text-[0.7em] font-semibold text-white ${p.ritiro ? "bg-[#b07d48]" : "bg-primary"}`}>{p.ritiro ? "DA RITIRARE" : "IN CONSEGNA"}</span>
                      </div>
                      <div className="truncate text-[0.85em] text-muted">{[p.label, p.carrier, p.title !== p.merchant ? p.title : ""].filter(Boolean).join(" · ")}</div>
                    </div>
                    {p.trackUrl && <a className="btn py-1" href={p.trackUrl} target="_blank" rel="noreferrer">Traccia</a>}
                    <Link href="/spedizioni" className="btn py-1">Apri</Link>
                    <button className="btn py-1" onClick={() => update(markParcelReceived(p.nKey, p.key))} title="Segna come ricevuto: risulta consegnato anche in Spedizioni">{p.ritiro ? "Ritirato" : "Arrivato"}</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {groups.map((g) =>
            g.items.length === 0 ? null : (
              <section key={g.title} className="card">
                <h2 className={`mb-2 font-semibold ${g.title === "Scaduti" ? "text-critical" : ""}`}>{g.title === "Scaduti" && <TriangleAlert size={16} className="mr-1 inline align-[-2px]" />}{g.title}</h2>
                <ul className="flex flex-col divide-y divide-line">
                  {g.items.map((it) => (
                    <li key={it.key} className={`flex items-start gap-3 py-2 ${it.done ? "opacity-60" : ""}`}>
                      {(() => { const I = ICON[it.source]; return <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-hover text-muted"><I size={17} aria-hidden /></span>; })()}
                      <div className="min-w-0 flex-1">
                        <div className={`font-medium ${it.done ? "line-through" : ""}`}>
                          {it.title}
                          {it.repeats && <Repeat size={14} className="ml-1.5 inline align-[-1px] text-muted" aria-label="si ripete" />}
                          {isDue(it) && !it.done && g.title !== "Scaduti" && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-[0.7em] font-semibold text-primary-fg">AVVISO</span>}
                        </div>
                        <div className="text-[0.85em] text-muted">{when(it.date, it.time)}{it.note ? ` · ${it.note}` : ""}</div>
                      </div>
                      {it.amount != null && (
                        <span className={`font-semibold tabular-nums ${it.sign < 0 ? "" : "text-green-700"}`}>{it.sign < 0 ? "−" : it.sign > 0 ? "+" : ""}{formatEur(it.amount)}</span>
                      )}
                      {!it.done && (
                        <button className="btn py-1" onClick={() => markDone(it)} title={it.source === "cedola" || it.source === "budget" || it.holiday || it.sport ? "Nascondi" : "Segna come fatto"}>
                          {it.source === "cedola" || it.source === "budget" || it.holiday || it.sport ? "Ok" : "Fatto"}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ),
          )}
          {media.length > 0 && (
            <section className="card">
              <h2 className="mb-2 font-semibold">Nuovi video e podcast</h2>
              <ul className="flex flex-col divide-y divide-line">
                {media.map((m) => (
                  <li key={m.key} className="flex items-center gap-3 py-2">
                    {m.kind === "video" ? <SquarePlay size={18} className="text-muted" aria-hidden /> : <Headphones size={18} className="text-muted" aria-hidden />}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{m.title}</div>
                      <div className="text-[0.85em] text-muted">{m.who} · {timeAgo(m.date)}</div>
                    </div>
                    <Link href={m.kind === "video" ? "/video" : "/ascolta"} className="btn py-1">Apri</Link>
                    <button className="btn-icon" onClick={() => dismiss(m.key)} aria-label="Nascondi">✕</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {tab === "scadenze" && (
        <section className="card">
          {state.notifications.deadlines.filter((d) => !d.preset).length === 0 ? <p className="text-muted">Nessuna scadenza inserita. Le scadenze generali (730, IMU, ISEE…) sono in «Casa e fisco».</p> : (
            <ul className="flex flex-col divide-y divide-line">
              {state.notifications.deadlines.filter((d) => !d.preset).map((d) => (
                <li key={d.id} className="py-3">
                  {editing === d.id ? (
                    <DeadlineForm edit={d} onDone={() => setEditing(null)} />
                  ) : (
                    <div className="flex items-start gap-3">
                      <div className="flex-1">
                        <div className="font-medium">{d.title}{d.amount != null && <span className="ml-2 tabular-nums text-muted">{d.kind === "pagamento" ? "−" : d.kind === "incasso" ? "+" : ""}{formatEur(d.amount)}</span>}</div>
                        <div className="text-[0.85em] text-muted">
                          {REPEATS.find(([v]) => v === d.repeat)?.[1]} dal {parseIso(d.date).toLocaleDateString("it-IT")}{d.time ? ` alle ${d.time}` : ""} · avviso {d.remindDays === 0 ? "il giorno stesso" : `${d.remindDays} giorni prima`}
                        </div>
                      </div>
                      <button className="btn py-1" onClick={() => setEditing(d.id)}>Modifica</button>
                      <button className="btn-icon" onClick={() => removeDeadline(d.id)} aria-label={`Elimina ${d.title}`}>✕</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
