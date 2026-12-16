"use client";

import { useState } from "react";
import { Copy, ExternalLink, EyeOff, Mail, Package, Plus, Trash2, Undo2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { timeAgo } from "@/lib/fetcher";
import { CARRIERS, effectiveStatus, mergeShipments, STATUS_LABEL, STATUS_ORDER, type Shipment, type ShipStatus } from "@/lib/shipments";
import type { ParcelEdit } from "@/lib/types";
import { useShipments } from "@/components/parcels/useShipments";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, Empty, Row, Section, SelectRow } from "@m/ui/kit";
import { SwipeRow, toast } from "@m/ui/overlays";
import { openExternal } from "@m/system/device";

const COLOR: Record<ShipStatus, string> = { ordinato: "#8e8e93", spedito: "#007aff", "in-consegna": "#ff6b2c", ritiro: "#af52de", consegnato: "#34c759", problema: "#ff3b30" };
const DAY = 86400000;

export default function Parcels() {
  const { state, update } = useHub();
  const { shipments, checkedAt, loading, error, refresh, connected, status } = useShipments();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const all = mergeShipments(state.parcels, shipments);
  const now = Date.now();
  const withEff = all.map((s) => ({ s, eff: effectiveStatus(s, new Date(now)) }));
  const active = withEff.filter((x) => !x.eff.old);
  const delivered = withEff.filter((x) => x.eff.old && now - Date.parse(x.s.updated) < 21 * DAY);
  const hide = (key: string, manual: boolean) => {
    update((s) => ({ ...s, parcels: { ...s.parcels, hidden: [...s.parcels.hidden, key].slice(-500), manual: s.parcels.manual.filter((m) => m.key !== key) } }));
    toast(manual ? "Eliminata" : "Nascosta", manual ? Trash2 : EyeOff);
  };
  const cur = withEff.find((x) => x.s.key === open);
  const cell = ({ s, eff }: (typeof withEff)[number]) => (
    <SwipeRow key={s.key} right={[{ label: s.manual ? "Elimina" : "Nascondi", color: s.manual ? "var(--ios-red)" : "var(--ios-gray)", icon: s.manual ? Trash2 : EyeOff, onPress: () => hide(s.key, !!s.manual) }]}>
      <button className="row row-tap gap-3 text-left" onClick={() => setOpen(s.key)}>
        <span className="row-icon !h-10 !w-10 !rounded-xl" style={{ background: COLOR[eff.status] }}><Package size={20} color="white" /></span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center justify-between gap-2"><span className="truncate t-headline">{s.merchant}</span><span className="shrink-0 t-foot font-semibold" style={{ color: COLOR[eff.status] }}>{eff.label}</span></span>
          <span className="truncate t-sub text-ios-label2">{s.title}</span>
          <Steps status={eff.status} />
        </span>
      </button>
    </SwipeRow>
  );

  return (
    <Screen title="Spedizioni" large onRefresh={connected ? async () => refresh() : undefined} right={<BarButton icon={Plus} label="Aggiungi a mano" onPress={() => setAdding(true)} />}>
      {checkedAt && <p className="px-4 pb-3 t-foot text-ios-label2">{loading ? "Cerco nelle email…" : `Controllato ${timeAgo(new Date(checkedAt).toISOString())}. Trascina in giù per aggiornare.`}</p>}
      {status && !connected && (
        <Section footer="Collega Google dal computer (Impostazioni › Google): poi i pacchi compaiono da soli anche qui.">
          <Row icon={Mail} iconBg="#ea4335" title="Gmail non collegato" subtitle="Serve per trovare le spedizioni nelle email" />
        </Section>
      )}
      {error && <p className="px-4 pb-3 t-sub text-ios-red">{error}</p>}
      <Section header={`In arrivo${active.length ? ` (${active.length})` : ""}`} footer={active.length ? "Tocca un pacco per seguirlo; scorri a sinistra per nasconderlo." : undefined}>
        {active.map(cell)}
        {!active.length && <div className="row-wrap"><Empty icon={Package} title={loading ? "Cerco nelle email…" : "Nessun pacco in arrivo"} /></div>}
      </Section>
      {delivered.length > 0 && <Section header="Consegnati o conclusi">{delivered.map(cell)}</Section>}
      <p className="px-8 pb-6 text-center t-foot text-ios-label2">L&apos;hub legge solo le email degli ultimi 40 giorni sulle spedizioni (BRT, GLS, SDA, Poste, DHL, UPS, FedEx, TNT, InPost, Amazon). Le email restano in Gmail.</p>

      <Sheet open={!!cur} onClose={() => setOpen(null)} title={cur?.s.merchant ?? ""} right={<button className="font-semibold" onClick={() => setOpen(null)}>Fine</button>}>
        {cur && <Detail key={cur.s.key} s={cur.s} eff={cur.eff} />}
      </Sheet>
      <AddSheet open={adding} onClose={() => setAdding(false)} />
    </Screen>
  );
}

function Steps({ status }: { status: ShipStatus }) {
  const steps: ShipStatus[] = ["ordinato", "spedito", "in-consegna", "consegnato"];
  const at = status === "ritiro" ? 2 : status === "problema" ? 1 : steps.indexOf(status);
  return (
    <span className="flex items-center gap-1" aria-hidden>
      {steps.map((st, i) => <span key={st} className="h-1 flex-1 rounded-full" style={{ background: i <= at ? COLOR[status] : "var(--ios-fill2)" }} />)}
    </span>
  );
}

function Detail({ s, eff }: { s: Shipment; eff: ReturnType<typeof effectiveStatus> }) {
  const { update } = useHub();
  const edit = (p: ParcelEdit | null) => update((st) => {
    const edits = { ...(st.parcels.edits ?? {}) };
    if (p === null) delete edits[s.key]; else edits[s.key] = { ...edits[s.key], ...p };
    return { ...st, parcels: { ...st.parcels, edits } };
  });
  const field = (key: "title" | "merchant" | "tracking", label: string, value: string) => (
    <label className="row gap-3">
      <span className="w-28 shrink-0">{label}</span>
      <input className="ios-field flex-1 text-right" defaultValue={value} onBlur={(e) => { const v = e.target.value.trim(); if (v !== value) edit({ [key]: key === "tracking" ? v.replace(/\s+/g, "") : v || value } as ParcelEdit); }} />
    </label>
  );
  return (
    <div className="pt-4">
      <div className="px-4 pb-4">
        <p className="t-title3">{s.title}</p>
        <p className="mt-1 t-sub text-ios-label2">{[s.carrier, s.tracking && `n° ${s.tracking}`, timeAgo(s.updated)].filter(Boolean).join(" · ")}</p>
        <div className="mt-3"><Steps status={eff.status} /></div>
        <p className="mt-1.5 t-sub font-semibold" style={{ color: COLOR[eff.status] }}>{eff.label}</p>
      </div>
      <Section>
        {s.trackUrl && <Row icon={ExternalLink} iconBg="#007aff" title="Segui la spedizione" chevron onPress={() => openExternal(s.trackUrl!)} />}
        {s.tracking && <Row icon={Copy} iconBg="#8e8e93" title="Copia numero" value={s.tracking} onPress={() => { void navigator.clipboard.writeText(s.tracking!); toast("Numero copiato", Copy); }} />}
        {s.messageId && <Row icon={Mail} iconBg="#ea4335" title="Apri l'email" chevron onPress={() => openExternal(`https://mail.google.com/mail/u/0/#all/${s.messageId}`)} />}
      </Section>
      <Section header="Correggi lo stato" footer="Se le email non bastano, segna tu a che punto è il pacco.">
        <SelectRow label="Stato" value={eff.status} options={[...STATUS_ORDER, "problema" as const].map((st) => ({ value: st, label: st === "in-consegna" ? "In consegna" : STATUS_LABEL[st] }))} onChange={(st) => edit({ status: st, statusAt: new Date().toISOString() })} />
      </Section>
      <Section header="Dati">
        {field("title", "Descrizione", s.title)}
        {field("merchant", "Negozio", s.merchant)}
        {field("tracking", "Tracciamento", s.tracking ?? "")}
        <SelectRow label="Corriere" value={s.carrier ?? ""} options={[{ value: "", label: "Non so" }, ...(s.carrier && !CARRIERS.some((c) => c.name === s.carrier) ? [{ value: s.carrier, label: s.carrier }] : []), ...CARRIERS.map((c) => ({ value: c.name, label: c.name }))]} onChange={(v) => edit({ carrier: v || null })} />
        {s.edited && <Row icon={Undo2} iconBg="#ff9500" title="Annulla le correzioni" onPress={() => edit(null)} />}
      </Section>
      {s.history.length > 1 && (
        <Section header={`${s.history.length} aggiornamenti`}>
          {[...s.history].reverse().map((h) => <Row key={h.messageId} multiline title={STATUS_LABEL[h.status]} subtitle={`${new Date(h.date).toLocaleDateString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${h.subject}`} />)}
        </Section>
      )}
    </div>
  );
}

function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { update } = useHub();
  const [title, setTitle] = useState("");
  const [tracking, setTracking] = useState("");
  const [carrier, setCarrier] = useState("");
  const t = tracking.trim().replace(/\s+/g, "");
  const save = () => {
    if (t.length < 6) return;
    update((s) => ({ ...s, parcels: { ...s.parcels, manual: [{ key: `man:${t}`, title: title.trim(), carrier: carrier || null, tracking: t, added: new Date().toISOString() }, ...s.parcels.manual.filter((m) => m.tracking !== t)] } }));
    setTitle(""); setTracking(""); setCarrier("");
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Nuovo pacco" detent="medium" left={<button onClick={onClose}>Annulla</button>} right={<button className="font-semibold disabled:opacity-40" disabled={t.length < 6} onClick={save}>Aggiungi</button>}>
      <div className="pt-4">
        <Section footer="Il numero di tracciamento è nell'email del negozio o del corriere.">
          <input className="row ios-field" placeholder="Cosa aspetti (es. Scarpe)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="row ios-field" placeholder="Numero di tracciamento" autoCapitalize="characters" value={tracking} onChange={(e) => setTracking(e.target.value)} />
          <SelectRow label="Corriere" value={carrier} options={[{ value: "", label: "Non so" }, ...CARRIERS.filter((c) => c.id !== "amazon").map((c) => ({ value: c.name, label: c.name }))]} onChange={setCarrier} />
        </Section>
      </div>
    </Sheet>
  );
}
