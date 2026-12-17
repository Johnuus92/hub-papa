"use client";

import { useSyncExternalStore, useState, type ReactNode } from "react";
import { Check, Copy, Download, ExternalLink, KeyRound, Link2, Smartphone, Unlink } from "lucide-react";
import { timeAgo } from "@/lib/fetcher";
import { SOURCES, APPLE_SHORTCUT_TYPES } from "@/lib/health";
import * as G from "@/lib/health-guide";
import { isIPhone, runAppleShortcut } from "./appleRun";
import { ANDROID_APK_URL, connectGarmin, connectWhoop, disconnect, ingestUrl, SHORTCUT_URL, type useHealth } from "./useHealth";

type H = ReturnType<typeof useHealth>;

/** Le quattro fonti, ognuna con i passi per collegarla. */
export default function HealthSources({ h }: { h: H }) {
  const iphone = useSyncExternalStore(noop, isIPhone, () => false);
  const whoop = h.links.find((l) => l.provider === "whoop");
  const garmin = h.links.find((l) => l.provider === "garmin");
  const phoneSrc = h.phone?.last_report?.source;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 xl:grid-cols-2">
        <Card color={SOURCES.apple.color} title="iPhone · Apple Salute" status={phoneSrc === "apple" || h.sources.has("apple") ? `Ultimo invio ${h.phone?.last_used && phoneSrc === "apple" ? timeAgo(h.phone.last_used) : "ricevuto"}` : null}>
          <p className="text-muted">{G.APPLE_INTRO}</p>
          <CodeBox h={h} />
          {SHORTCUT_URL ? (
            <>
              <Steps items={G.APPLE_STEPS_READY} />
              <div className="flex flex-wrap gap-2">
                <a className="btn btn-primary" href={SHORTCUT_URL} target="_blank" rel="noreferrer"><Link2 size={16} /> Aggiungi il comando</a>
                {iphone && <button className="btn" onClick={runAppleShortcut}><Smartphone size={16} /> Invia adesso i dati</button>}
              </div>
            </>
          ) : (
            <details className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer font-medium">Il comando non è ancora pronto: come prepararlo (una volta sola, per tutta la famiglia)</summary>
              <Steps items={G.APPLE_BUILD_STEPS.map((s) => s.replace("{TIPI}", APPLE_SHORTCUT_TYPES.slice(1).map((t) => t.it + (t.group === "Ora" ? " (per ora)" : t.group === "Giorno" ? " (per giorno)" : "")).join(", ")).replace("{URL}", ingestUrl()))} />
              <p className="mt-2 text-[0.85em] text-muted">Poi per tutti gli altri bastano 4 tocchi: aggiungere il comando dal link e incollare il proprio codice.</p>
            </details>
          )}
          <p className="text-[0.85em] text-muted">{G.APPLE_NOTE}</p>
          <PhoneReport h={h} source="apple" />
        </Card>

        <Card color={SOURCES.android.color} title="Android · Health Connect" status={phoneSrc === "android" || h.sources.has("android") ? `Ultimo invio ${h.phone?.last_used && phoneSrc === "android" ? timeAgo(h.phone.last_used) : "ricevuto"}` : null}>
          <p className="text-muted">{G.ANDROID_INTRO}</p>
          <CodeBox h={h} />
          <Steps items={G.ANDROID_STEPS} />
          <a className="btn btn-primary self-start" href={ANDROID_APK_URL}><Download size={16} /> Scarica l&apos;app (Android)</a>
          <p className="text-[0.85em] text-muted">L&apos;app è nostra, gratuita e senza pubblicità: non è sul Play Store, per questo Android chiede il permesso di installarla.</p>
          <PhoneReport h={h} source="android" />
        </Card>

        <Card color={SOURCES.whoop.color} title="Whoop" status={whoop?.connected ? `Collegato${whoop.label ? ` (${whoop.label})` : ""}${whoop.syncedAt ? ` · letto ${timeAgo(whoop.syncedAt)}` : ""}` : null} error={whoop?.connected ? whoop.error : null}>
          <p className="text-muted">{G.WHOOP_INTRO}</p>
          {whoop?.connected ? (
            <Disconnect h={h} provider="whoop" />
          ) : !h.ready.whoop ? (
            <p className="text-[0.9em]">Whoop sarà disponibile appena configurato sul server (chiavi WHOOP_CLIENT_ID e WHOOP_CLIENT_SECRET, vedi docs/salute.md).</p>
          ) : (
            <>
              <Steps items={G.WHOOP_STEPS} />
              <WhoopButton />
            </>
          )}
        </Card>

        <Card color={SOURCES.garmin.color} title="Garmin" status={garmin?.connected ? `Collegato${garmin.label ? ` (${garmin.label})` : ""}${garmin.syncedAt ? ` · letto ${timeAgo(garmin.syncedAt)}` : ""}` : null} error={garmin?.connected ? garmin.error : null}>
          <p className="text-muted">{G.GARMIN_INTRO}</p>
          {garmin?.connected ? <Disconnect h={h} provider="garmin" /> : <GarminForm h={h} />}
        </Card>
      </div>
      <p className="text-[0.85em] text-muted">{G.PRIVACY_NOTE}</p>
    </div>
  );
}

function Card({ color, title, status, error, children }: { color: string; title: string; status: string | null; error?: string | null; children: ReactNode }) {
  return (
    <article className="card flex flex-col gap-3" style={{ borderTop: `4px solid ${color}` }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[1.1em] font-bold">{title}</h3>
        {status && <span className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-0.5 text-[0.8em] font-semibold text-primary"><Check size={13} /> {status}</span>}
      </div>
      {error && <p className="text-[0.9em] text-critical">⚠ {error}</p>}
      {children}
    </article>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="list-decimal pl-5 text-[0.92em] leading-relaxed">
      {items.map((s) => <li key={s}>{s}</li>)}
    </ol>
  );
}

/** Codice personale per i telefoni (lo stesso per iPhone e Android). */
function CodeBox({ h }: { h: H }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const create = async () => {
    setBusy(true);
    setErr("");
    try {
      await h.newCode();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Errore");
    } finally {
      setBusy(false);
    }
  };
  if (!h.code)
    return (
      <div className="flex flex-col gap-1">
        <button className="btn self-start" onClick={() => void create()} disabled={busy}><KeyRound size={16} /> {busy ? "Creo…" : h.phone ? "Mostra un nuovo codice personale" : "Crea il codice personale"}</button>
        {h.phone && <p className="text-[0.8em] text-muted">Il codice c&apos;è già ma non è salvato su questo dispositivo: crearne uno nuovo disattiva il vecchio (andrà incollato di nuovo sul telefono).</p>}
        {err && <p className="text-[0.85em] text-critical">{err}</p>}
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2">
      <span className="text-[0.85em] text-muted">Codice personale</span>
      <code className="rounded-lg bg-background px-2 py-1 font-mono text-[1.05em] tracking-wider">{h.code}</code>
      <button className="btn" onClick={async () => { await navigator.clipboard.writeText(h.code!); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
        <Copy size={15} /> {copied ? "Copiato" : "Copia codice"}
      </button>
      <button className="text-[0.8em] text-muted underline" onClick={() => confirm("Creare un nuovo codice? Quello vecchio smette di funzionare e va incollato di nuovo sui telefoni.") && void create()}>cambia</button>
    </div>
  );
}

function PhoneReport({ h, source }: { h: H; source: "apple" | "android" }) {
  const r = h.phone?.last_report;
  if (!r || r.source !== source) return null;
  return (
    <p className="text-[0.85em] text-muted">
      <Smartphone size={13} className="mr-1 inline" />
      Ultimo invio {h.phone?.last_used ? timeAgo(h.phone.last_used) : ""}: {r.saved ?? 0} valori salvati{r.lines ? ` da ${r.lines} righe` : ""}.
      {r.unknown && r.unknown.length > 0 && <> Tipi non riconosciuti: {r.unknown.join(", ")}.</>}
    </p>
  );
}

function WhoopButton() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="flex flex-col gap-1">
      <button
        className="btn btn-primary self-start"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr("");
          try {
            location.href = await connectWhoop();
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Errore");
            setBusy(false);
          }
        }}
      >
        <Link2 size={16} /> {busy ? "Apro Whoop…" : "Collega Whoop"}
      </button>
      {err && <p className="text-[0.85em] text-critical">{err}</p>}
    </div>
  );
}

function GarminForm({ h }: { h: H }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <>
      <Steps items={G.GARMIN_STEPS} />
      <a className="btn self-start" href={G.GARMIN_KEY_URL} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Apri Garmin Connect</a>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          try {
            await connectGarmin(key);
            setKey("");
            await Promise.all([h.reloadLinks(), h.reload()]);
          } catch (x) {
            setErr(x instanceof Error ? x.message : "Errore");
          } finally {
            setBusy(false);
          }
        }}
      >
        <input className="input min-w-0 flex-1 font-mono" placeholder="Incolla qui la chiave Garmin" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} aria-label="Chiave personale Garmin" />
        <button className="btn btn-primary" disabled={busy || key.trim().length < 16}>{busy ? "Controllo e leggo l'ultimo mese…" : "Collega Garmin"}</button>
      </form>
      {err && <p className="text-[0.85em] text-critical">{err}</p>}
    </>
  );
}

function Disconnect({ h, provider }: { h: H; provider: "whoop" | "garmin" }) {
  const name = provider === "whoop" ? "Whoop" : "Garmin";
  return (
    <button
      className="btn self-start"
      onClick={async () => {
        if (!confirm(`Scollegare ${name}? L'hub smette di leggere i nuovi dati.`)) return;
        const drop = confirm(`Vuoi cancellare anche i dati di ${name} già salvati nell'hub? (OK = cancella, Annulla = tienili)`);
        await disconnect(provider, drop);
        await Promise.all([h.reloadLinks(), h.reload()]);
      }}
    >
      <Unlink size={16} /> Scollega {name}
    </button>
  );
}

function noop() {
  return () => {};
}
