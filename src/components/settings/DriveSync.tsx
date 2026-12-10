"use client";

import { useEffect, useRef, useState } from "react";
import { useHub } from "@/lib/store";
import { apiFetch } from "@/lib/apiFetch";
import { connectGoogle, useGoogleStatus } from "@/lib/google-client";
import { useShopping } from "@/lib/shopping/useShopping";
import { buildExport } from "@/lib/export";
import type { HubState } from "@/lib/types";

const SIG_KEY = "hub:drive:sig";
const AT_KEY = "hub:drive:at";

/** Firma dei dati che finiscono su Drive: se non cambia, non si ricarica nulla. */
function signature(state: HubState, shop: { lists: unknown[]; items: unknown[] }) {
  const s = JSON.stringify([state.work, state.notifications.deadlines, shop.lists, shop.items]);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return String(h);
}

async function upload(state: HubState, shop: ReturnType<typeof useShopping>) {
  const files = buildExport(state, { lists: shop.lists, items: shop.items });
  const r = await apiFetch("/api/google/drive", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ files }) });
  const d = (await r.json().catch(() => ({}))) as { error?: string; folder?: string | null; at?: string };
  if (!r.ok) throw new Error(d.error ?? "Copia su Drive non riuscita");
  localStorage.setItem(SIG_KEY, signature(state, shop));
  localStorage.setItem(AT_KEY, d.at ?? new Date().toISOString());
  return d;
}

/** Copia automatica su Drive: un minuto dopo l'ultima modifica, se attiva. */
export function DriveWatcher() {
  const { state } = useHub();
  const { status } = useGoogleStatus();
  const shop = useShopping();
  const on = !!state.settings.driveSync && !!status?.drive;
  const ref = useRef({ state, shop });
  useEffect(() => {
    ref.current = { state, shop };
  });
  const sig = on && !shop.loading ? signature(state, shop) : "";
  useEffect(() => {
    if (!sig || localStorage.getItem(SIG_KEY) === sig) return;
    const t = setTimeout(() => void upload(ref.current.state, ref.current.shop).catch(() => {}), 60_000);
    return () => clearTimeout(t);
  }, [sig]);
  return null;
}

/** Sezione delle impostazioni: cosa è già sincronizzato, Google Drive, iCloud. */
export default function DriveSync() {
  const { state, update, cloudEnabled } = useHub();
  const { status } = useGoogleStatus();
  const shop = useShopping();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<{ url?: string; at?: string } | null>(null);

  useEffect(() => {
    if (!status?.drive) return;
    apiFetch("/api/google/drive")
      .then((r) => r.json())
      .then((d: { folder?: { url?: string } | null; files?: { name: string; modifiedTime?: string }[] }) =>
        setInfo({ url: d.folder?.url, at: d.files?.find((f) => f.name === "hub-backup.json")?.modifiedTime }),
      )
      .catch(() => {});
  }, [status?.drive]);

  async function syncNow() {
    setBusy(true);
    setMsg("");
    try {
      const d = await upload(state, shop);
      setInfo({ url: d.folder ?? info?.url, at: d.at });
      setMsg("Copiato su Google Drive.");
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  async function restore() {
    setBusy(true);
    try {
      const r = await apiFetch("/api/google/drive?backup=1");
      const d = (await r.json()) as { backup?: HubState & { shoppingCloud?: unknown }; error?: string };
      if (!r.ok || !d.backup || d.backup.version !== 1) throw new Error(d.error ?? "Backup non valido");
      const { shoppingCloud: _drop, ...data } = d.backup;
      void _drop;
      update(() => data as HubState);
      setMsg("Dati ripristinati dal backup su Drive (la lista della spesa condivisa resta quella attuale).");
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  function downloadReadable() {
    const files = buildExport(state, { lists: shop.lists, items: shop.items }).filter((f) => f.name.endsWith(".md"));
    const text = files.map((f) => f.content).join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    a.download = `hub-esportazione-${new Date().toLocaleDateString("en-CA")}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" }) : "mai");

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl bg-hover/60 p-3 text-[0.92em]">
        <p className="font-semibold">Cosa è già sincronizzato</p>
        <ul className="mt-1 list-disc pl-5">
          <li>{cloudEnabled ? "Calendario, attività, note e impostazioni sono salvati sul tuo account dell'hub: li ritrovi uguali su ogni PC, tablet o telefono con cui accedi." : "Attiva l'accesso con Google sul sito per avere gli stessi dati su ogni dispositivo."}</li>
          <li>La lista della spesa condivisa si aggiorna in tempo reale tra le persone che la usano.</li>
          <li>Il calendario va già su <b>Google Calendar</b> (sezione Calendario › Google Calendar) e su <b>Apple Calendario / iPhone</b> con l&apos;indirizzo di abbonamento (Calendario › «Crea indirizzo calendario»).</li>
        </ul>
      </div>

      <div>
        <h3 className="mb-1 font-semibold">Google Drive</h3>
        <p className="text-[0.92em] text-muted">Una cartella «Hub personale» sul tuo Drive con Calendario, Attività, Note e Lista della spesa in file leggibili, più il backup completo. L&apos;hub vede solo i file che crea lui, non il resto del Drive.</p>
        {!status?.connected ? (
          <p className="mt-2 text-[0.92em]">Prima collega l&apos;account Google qui sopra.</p>
        ) : !status.drive ? (
          <div className="mt-2 flex flex-col items-start gap-1">
            <button className="btn btn-primary" onClick={() => connectGoogle("/impostazioni#dati").catch((e: Error) => setMsg(e.message))}>Autorizza Google Drive</button>
            <span className="text-[0.85em] text-muted">Google chiederà di nuovo il consenso, aggiungendo solo il permesso per la cartella dell&apos;hub.</span>
          </div>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-5 w-5" checked={!!state.settings.driveSync} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, driveSync: e.target.checked } }))} />
              Aggiorna Drive in automatico (un minuto dopo ogni modifica)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn" onClick={syncNow} disabled={busy}>{busy ? "Copio…" : "Copia adesso"}</button>
              {info?.url && <a className="btn" href={info.url} target="_blank" rel="noreferrer">Apri la cartella su Drive</a>}
              <button className="btn" onClick={restore} disabled={busy || !info?.at} title="Sostituisce i dati dell'hub con quelli dell'ultimo backup su Drive">Ripristina da Drive</button>
            </div>
            <p className="text-[0.85em] text-muted">Ultima copia: {fmt(info?.at ?? (typeof window !== "undefined" ? localStorage.getItem(AT_KEY) ?? undefined : undefined))}</p>
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-1 font-semibold">iCloud</h3>
        <p className="text-[0.92em] text-muted">
          Apple non offre a siti esterni un modo gratuito per scrivere in iCloud (Note, Promemoria, iCloud Drive). Quello che si può fare: il calendario con l&apos;abbonamento in Apple Calendario (si aggiorna da solo, anche su iPhone), e per il resto scaricare i dati e salvarli in iCloud Drive.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn" onClick={downloadReadable}>Scarica calendario, attività, note e spesa (.md)</button>
        </div>
      </div>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
