"use client";

import { useState } from "react";
import { useHub } from "@/lib/store";
import { occurrences, parseIso } from "@/lib/agenda";
import { removedPresets, restorePreset, TEMPLATES } from "@/lib/scadenze-italia";
import { useNow } from "@/lib/useNow";
import DeadlineForm from "./DeadlineForm";
import BillCompare from "./BillCompare";
import type { Deadline } from "@/lib/types";

const fmt = (s: string) => parseIso(s).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

function nextDate(d: Deadline, now: number) {
  return occurrences(d, new Date(now - 86400000), new Date(now + 3 * 366 * 86400000))[0] ?? d.date;
}

/** Scadenze generali (fisco) inserite dall'hub, modelli per le proprie e confronto bollette. Volutamente sobria. */
export default function CasaFisco({ onRemove }: { onRemove: (id: string) => void }) {
  const { state, update } = useHub();
  const now = useNow(60 * 60 * 1000);
  const [editing, setEditing] = useState<string | null>(null);
  const [tpl, setTpl] = useState<string | null>(null);
  const [added, setAdded] = useState("");

  const presets = state.notifications.deadlines
    .filter((d) => d.preset)
    .map((d) => ({ d, next: nextDate(d, now) }))
    .sort((a, b) => a.next.localeCompare(b.next));
  const removed = removedPresets(state);
  const template = TEMPLATES.find((t) => t.id === tpl);

  return (
    <div className="flex flex-col gap-5">
      <section className="card">
        <h2 className="font-semibold">Scadenze generali</h2>
        <p className="mb-2 text-[0.9em] text-muted">
          Le ho inserite io. Ricevi un avviso solo quando si avvicinano, senza riempire le notifiche. Togli quelle che non ti riguardano, qui o da «Impostazioni».
        </p>
        <ul className="flex flex-col divide-y divide-line">
          {presets.map(({ d, next }) => (
            <li key={d.id} className="py-2">
              {editing === d.id ? (
                <DeadlineForm edit={d} onDone={() => setEditing(null)} />
              ) : (
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{d.title}</div>
                    <div className="text-[0.85em] text-muted">
                      {d.opens
                        ? `dal ${fmt(occOpen(d, next))} al ${fmt(next)}`
                        : `prossima: ${fmt(next)}`}
                    </div>
                    {d.note && <div className="text-[0.85em] text-muted">{d.note}</div>}
                  </div>
                  <button className="btn py-1" onClick={() => setEditing(d.id)}>Modifica</button>
                  <button className="btn-icon" onClick={() => onRemove(d.id)} aria-label={`Togli ${d.title}`} title="Non mi riguarda">✕</button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {removed.length > 0 && (
          <p className="mt-2 text-[0.85em] text-muted">
            Tolte:{" "}
            {removed.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ", "}
                {p.title}{" "}
                <button className="underline" onClick={() => update((s) => restorePreset(s, p.id))}>rimetti</button>
              </span>
            ))}
          </p>
        )}
      </section>

      <section className="card">
        <h2 className="font-semibold">Aggiungi le tue</h2>
        <p className="mb-3 text-[0.9em] text-muted">Scegli cosa aggiungere: imposto io la cadenza tipica, tu metti la data della prossima scadenza e l&apos;importo.</p>
        <div className="mb-3 flex flex-wrap gap-2">
          {TEMPLATES.map((t) => (
            <button key={t.id} className={`chip ${tpl === t.id ? "chip-active" : ""}`} onClick={() => { setTpl(tpl === t.id ? null : t.id); setAdded(""); }}>
              {t.label}
            </button>
          ))}
        </div>
        {template && (
          <div className="rounded-lg border border-line p-3">
            {template.note && <p className="mb-2 text-[0.9em] text-muted">{template.note}</p>}
            <DeadlineForm
              key={template.id}
              template={template}
              onDone={() => {
                setAdded(`Aggiunta: ${template.title}. La trovi in «Le mie scadenze».`);
                setTpl(null);
              }}
            />
            {template.bill && <p className="mt-2 text-[0.85em] text-muted">Più sotto puoi inserire i dati della bolletta per vedere se ci sono offerte più convenienti.</p>}
          </div>
        )}
        {added && <p role="status" className="text-[0.9em]">{added}</p>}
      </section>

      <BillCompare />
    </div>
  );
}

function occOpen(d: Deadline, next: string) {
  const days = Math.round((parseIso(d.date).getTime() - parseIso(d.opens!).getTime()) / 86400000);
  const o = new Date(parseIso(next).getTime() - days * 86400000);
  return `${o.getFullYear()}-${String(o.getMonth() + 1).padStart(2, "0")}-${String(o.getDate()).padStart(2, "0")}`;
}
