"use client";

import { useState, type FormEvent } from "react";
import { Copy, ExternalLink, EyeOff, Mail, Package, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { timeAgo } from "@/lib/fetcher";
import { CARRIERS, effectiveStatus, mergeShipments, STATUS_LABEL, STATUS_ORDER, type Shipment, type ShipStatus } from "@/lib/shipments";
import type { ParcelEdit } from "@/lib/types";
import ConnectGoogle from "@/components/google/ConnectGoogle";
import { useShipments } from "./useShipments";

const STATUS_COLOR: Record<ShipStatus, string> = {
  ordinato: "var(--text-secondary)",
  spedito: "var(--info)",
  "in-consegna": "var(--accent)",
  ritiro: "var(--chart-7)",
  consegnato: "var(--success)",
  problema: "var(--danger)",
};
const DAY = 86400000;
const nowMs = () => Date.now();

export default function ParcelsPage() {
  const { state, update } = useHub();
  const { shipments, checkedAt, loading, error, refresh, connected, status } = useShipments();
  const [showAdd, setShowAdd] = useState(false);

  const all = mergeShipments(state.parcels, shipments);
  const now = nowMs();
  const withEff = all.map((s) => ({ s, eff: effectiveStatus(s, new Date(now)) }));
  const active = withEff.filter((x) => !x.eff.old);
  const delivered = withEff.filter((x) => x.eff.old && now - Date.parse(x.s.updated) < 21 * DAY);
  const hide = (key: string) => update((s) => ({ ...s, parcels: { ...s.parcels, hidden: [...s.parcels.hidden, key].slice(-500), manual: s.parcels.manual.filter((m) => m.key !== key) } }));

  return (
    <div className="page flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Spedizioni</h1>
          <p className="text-muted">I pacchi in arrivo, trovati da soli nelle email di conferma di negozi e corrieri.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {checkedAt && <span className="text-[0.85em] text-muted">Controllato {timeAgo(new Date(checkedAt).toISOString())}</span>}
          {connected && <button className="btn" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> {loading ? "Cerco nelle email…" : "Aggiorna"}</button>}
          <button className="btn" onClick={() => setShowAdd((s) => !s)}><Plus size={16} /> Aggiungi a mano</button>
        </div>
      </header>

      {status && !connected && (
        <section className="card flex flex-col gap-2">
          <h2 className="font-semibold">Collega Gmail per trovare le spedizioni da solo</h2>
          <ConnectGoogle what="le email con le spedizioni" />
        </section>
      )}
      {error && <p className="text-critical">⚠ {error}</p>}
      {showAdd && <AddForm onDone={() => setShowAdd(false)} />}

      <section className="flex flex-col gap-3">
        <h2 className="text-[1.2em] font-bold">In arrivo {active.length > 0 && <span className="text-muted">({active.length})</span>}</h2>
        {active.length === 0 ? (
          <p className="text-muted">{loading ? "Cerco nelle email…" : "Nessun pacco in arrivo."}</p>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">{active.map(({ s, eff }) => <ShipCard key={s.key} s={s} eff={eff} onHide={() => hide(s.key)} />)}</div>
        )}
      </section>
      {delivered.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[1.2em] font-bold">Consegnati o conclusi</h2>
          <div className="grid gap-3 xl:grid-cols-2">{delivered.map(({ s, eff }) => <ShipCard key={s.key} s={s} eff={eff} onHide={() => hide(s.key)} />)}</div>
        </section>
      )}
      <p className="text-[0.85em] text-muted">
        L&apos;hub legge solo le email degli ultimi 40 giorni che parlano di spedizioni e riconosce numero di tracciamento e corriere (BRT, GLS, SDA, Poste, DHL, UPS, FedEx, TNT, InPost, Amazon).
        Lo stato aggiornato al minuto si vede sul sito del corriere con «Segui la spedizione». Le email restano in Gmail: qui non si salva niente.
      </p>
    </div>
  );
}

function Steps({ status }: { status: ShipStatus }) {
  const steps: ShipStatus[] = ["ordinato", "spedito", "in-consegna", "consegnato"];
  const at = status === "ritiro" ? 2 : status === "problema" ? 1 : steps.indexOf(status);
  return (
    <div className="flex items-center gap-1" aria-hidden>
      {steps.map((st, i) => (
        <div key={st} className="h-1.5 flex-1 rounded-full" style={{ background: i <= at ? STATUS_COLOR[status] : "var(--line)" }} />
      ))}
    </div>
  );
}

function ShipCard({ s, eff, onHide }: { s: Shipment; eff: ReturnType<typeof effectiveStatus>; onHide: () => void }) {
  const { update } = useHub();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const edit = (p: ParcelEdit | null) =>
    update((st) => {
      const edits = { ...(st.parcels.edits ?? {}) };
      if (p === null) delete edits[s.key];
      else edits[s.key] = { ...edits[s.key], ...p };
      return { ...st, parcels: { ...st.parcels, edits } };
    });
  const setStatus = (status: ShipStatus) => edit({ status, statusAt: new Date().toISOString() });
  return (
    <article className="card flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-background"><Package size={20} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{s.merchant}</span>
            <span className="rounded-full px-2.5 py-0.5 text-[0.8em] font-semibold text-primary-fg" style={{ background: STATUS_COLOR[eff.status] }}>{eff.label}</span>
          </div>
          <p className="truncate text-[0.95em]" title={s.title}>{s.title}</p>
          <p className="text-[0.85em] text-muted">
            {[s.carrier, s.tracking && `n° ${s.tracking}`, timeAgo(s.updated)].filter(Boolean).join(" · ")}
          </p>
        </div>
        <button className={`btn-icon ${editing ? "text-primary" : ""}`} onClick={() => setEditing(!editing)} title="Modifica" aria-label="Modifica" aria-pressed={editing}><Pencil size={15} /></button>
        <button className="btn-icon" onClick={onHide} title={s.manual ? "Elimina" : "Nascondi"} aria-label={s.manual ? "Elimina" : "Nascondi"}>{s.manual ? <Trash2 size={15} /> : <EyeOff size={15} />}</button>
      </div>
      <Steps status={eff.status} />
      {editing && <EditPanel s={s} eff={eff.status} onEdit={edit} onStatus={setStatus} onDone={() => setEditing(false)} />}
      <div className="flex flex-wrap gap-2">
        {s.trackUrl && <a className="btn btn-primary py-1" href={s.trackUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Segui la spedizione</a>}
        {s.tracking && <button className="btn py-1" onClick={() => { navigator.clipboard.writeText(s.tracking!); setCopied(true); }}><Copy size={15} /> {copied ? "Copiato" : "Copia numero"}</button>}
        {s.messageId && <a className="btn py-1" href={`https://mail.google.com/mail/u/0/#all/${s.messageId}`} target="_blank" rel="noreferrer"><Mail size={15} /> Email</a>}
      </div>
      {s.history.length > 1 && (
        <details className="text-[0.88em]">
          <summary className="cursor-pointer text-muted">{s.history.length} aggiornamenti</summary>
          <ol className="mt-2 flex flex-col gap-1 border-l-2 border-line pl-3">
            {[...s.history].reverse().map((h) => (
              <li key={h.messageId}><b>{STATUS_LABEL[h.status]}</b> · {new Date(h.date).toLocaleDateString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · <span className="text-muted">{h.subject}</span></li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}

function AddForm({ onDone }: { onDone: () => void }) {
  const { update } = useHub();
  const [title, setTitle] = useState("");
  const [tracking, setTracking] = useState("");
  const [carrier, setCarrier] = useState("");
  const save = (e: FormEvent) => {
    e.preventDefault();
    const t = tracking.trim().replace(/\s+/g, "");
    if (t.length < 6) return;
    update((s) => ({ ...s, parcels: { ...s.parcels, manual: [{ key: `man:${t}`, title: title.trim(), carrier: carrier || null, tracking: t, added: new Date().toISOString() }, ...s.parcels.manual.filter((m) => m.tracking !== t)] } }));
    onDone();
  };
  return (
    <form onSubmit={save} className="card grid gap-2 sm:grid-cols-[1fr_1fr_200px_auto]">
      <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cosa aspetti (es. Scarpe)" aria-label="Descrizione" />
      <input className="input" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="Numero di tracciamento" aria-label="Numero di tracciamento" required />
      <select className="input" value={carrier} onChange={(e) => setCarrier(e.target.value)} aria-label="Corriere">
        <option value="">Corriere: non so</option>
        {CARRIERS.filter((c) => c.id !== "amazon").map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
      </select>
      <button className="btn btn-primary">Aggiungi</button>
    </form>
  );
}


/** Correzione a mano: stato (quando le email non bastano) e dati della spedizione. */
function EditPanel({ s, eff, onEdit, onStatus, onDone }: { s: Shipment; eff: ShipStatus; onEdit: (p: ParcelEdit | null) => void; onStatus: (st: ShipStatus) => void; onDone: () => void }) {
  const [title, setTitle] = useState(s.title);
  const [merchant, setMerchant] = useState(s.merchant);
  const [tracking, setTracking] = useState(s.tracking ?? "");
  const [carrier, setCarrier] = useState(s.carrier ?? "");
  const save = (e: FormEvent) => {
    e.preventDefault();
    onEdit({ title: title.trim() || s.title, merchant: merchant.trim() || s.merchant, tracking: tracking.trim().replace(/\s+/g, ""), carrier: carrier || null });
    onDone();
  };
  return (
    <form onSubmit={save} className="flex flex-col gap-3 rounded-xl bg-hover/60 p-3">
      <div>
        <p className="mb-1.5 text-[0.85em] font-semibold text-muted">Stato</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Stato della spedizione">
          {[...STATUS_ORDER, "problema" as const].map((st) => (
            <button
              type="button"
              key={st}
              role="radio"
              aria-checked={eff === st}
              className="rounded-full border px-2.5 py-1 text-[0.85em] font-medium"
              style={eff === st ? { background: STATUS_COLOR[st], borderColor: STATUS_COLOR[st], color: "var(--text-inverse)" } : { borderColor: "var(--line)" }}
              onClick={() => onStatus(st)}
            >
              {st === "in-consegna" ? "In consegna" : STATUS_LABEL[st]}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-[0.85em] text-muted">Descrizione<input className="input text-foreground" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[0.85em] text-muted">Negozio<input className="input text-foreground" value={merchant} onChange={(e) => setMerchant(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[0.85em] text-muted">Numero di tracciamento<input className="input text-foreground" value={tracking} onChange={(e) => setTracking(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[0.85em] text-muted">
          Corriere
          <select className="input text-foreground" value={carrier} onChange={(e) => setCarrier(e.target.value)}>
            <option value="">Non so</option>
            {carrier && !CARRIERS.some((c) => c.name === carrier) && <option value={carrier}>{carrier}</option>}
            {CARRIERS.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary py-1">Salva</button>
        <button type="button" className="btn py-1" onClick={onDone}>Chiudi</button>
        {s.edited && <button type="button" className="btn py-1" onClick={() => { onEdit(null); onDone(); }}>Annulla le correzioni</button>}
      </div>
    </form>
  );
}
