"use client";

import { useState, type FormEvent } from "react";
import { Copy, ExternalLink, RefreshCw } from "lucide-react";
import { useHub } from "@/lib/store";
import { connectICloud, disconnectICloud, setICloudRead, useICloudStatus } from "@/lib/icloud-client";
import { useICloudSync } from "@/components/calendar/ICloudCalendarSync";

const newToken = () => {
  const b = new Uint8Array(30);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** iCloud: Calendario nei due sensi (CalDAV) e backup automatico in iCloud Drive con Comandi Apple. */
export default function ICloudSettings() {
  const { state, update, session, cloudEnabled } = useHub();
  const status = useICloudStatus(!!session);
  const sync = useICloudSync();
  const [appleId, setAppleId] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);

  async function connect(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      await connectICloud(appleId, pw);
      setPw("");
      setMsg("Collegato. Il calendario «Hub personale» compare su iPhone e Mac entro un minuto.");
      setTimeout(() => sync.syncNow(), 500);
    } catch (err) {
      setMsg((err as Error).message);
    }
    setBusy(false);
  }

  const token = state.settings.exportToken;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const link = token ? `${origin}/api/export?t=${token}` : "";
  const setToken = (t: string | undefined) => update((s) => ({ ...s, settings: { ...s.settings, exportToken: t } }));

  if (!cloudEnabled || !session)
    return <p className="text-[0.92em]">Per iCloud serve aver fatto l&apos;accesso con Google all&apos;hub: così il collegamento resta salvato sul tuo account.</p>;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="mb-1 font-semibold">Calendario iCloud (automatico, nei due sensi)</h3>
        <p className="text-[0.92em] text-muted">
          L&apos;hub scrive eventi, scadenze, ferie e permessi in un calendario «Hub personale» del tuo iCloud, e mostra qui i calendari di iPhone e Mac. Serve una <b>password per le app</b>, non la password dell&apos;Apple ID: la crei in un minuto e puoi revocarla quando vuoi.
        </p>
        {!status?.connected ? (
          <form onSubmit={connect} className="mt-3 flex flex-col gap-2 rounded-xl border border-line p-3">
            <ol className="list-decimal pl-5 text-[0.92em]">
              <li>
                Apri{" "}
                <a className="underline" href="https://account.apple.com/account/manage" target="_blank" rel="noreferrer">
                  account.apple.com <ExternalLink size={12} className="inline" />
                </a>{" "}
                › Accesso e sicurezza › <b>Password specifiche per le app</b> › «+», chiamala «Hub».
              </li>
              <li>Copia la password (formato xxxx-xxxx-xxxx-xxxx) e incollala qui sotto con il tuo Apple ID.</li>
            </ol>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-[0.9em]">
                Apple ID (email)
                <input className="input" type="email" autoComplete="username" value={appleId} onChange={(e) => setAppleId(e.target.value)} required />
              </label>
              <label className="flex flex-col gap-1 text-[0.9em]">
                Password per le app
                <input className="input" type="password" autoComplete="off" placeholder="xxxx-xxxx-xxxx-xxxx" value={pw} onChange={(e) => setPw(e.target.value)} required />
              </label>
            </div>
            <button className="btn btn-primary self-start" disabled={busy}>{busy ? "Collego…" : "Collega iCloud"}</button>
            <p className="text-[0.82em] text-muted">La password viene salvata cifrata sul server dell&apos;hub e usata solo per il calendario.</p>
          </form>
        ) : (
          <div className="mt-3 flex flex-col gap-3 rounded-xl border border-line p-3">
            <p>
              Collegato come <b>{status.appleId}</b>.{" "}
              {sync.status === "sync" ? "Sincronizzo…" : sync.status === "ok" ? `Ultimo invio: ${sync.message}.` : sync.status === "errore" ? <span className="text-red-700">Errore: {sync.message}</span> : ""}
            </p>
            {status.error && <p className="text-red-700">{status.error}</p>}
            {!!status.calendars?.length && (
              <div>
                <p className="mb-1 text-[0.92em] font-medium">Calendari di iCloud da mostrare nell&apos;hub</p>
                <ul className="flex flex-col gap-1">
                  {status.calendars.filter((c) => !c.hub).map((c) => (
                    <li key={c.url}>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="h-5 w-5"
                          checked={c.read}
                          onChange={(e) => {
                            const read = status.calendars!.filter((x) => !x.hub && (x.url === c.url ? e.target.checked : x.read)).map((x) => x.url);
                            void setICloudRead(read);
                          }}
                        />
                        <span className="inline-block h-3 w-3 rounded-full" style={{ background: c.color ?? "#8e8e93" }} />
                        {c.name}
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={sync.syncNow}><RefreshCw size={15} /> Sincronizza adesso</button>
              <button className="btn" onClick={() => confirm("Scollegare iCloud? Il calendario «Hub personale» resta su iCloud e puoi eliminarlo da iPhone.") && void disconnectICloud()}>Scollega</button>
            </div>
          </div>
        )}
        {msg && <p className="mt-2" role="status">{msg}</p>}
      </div>

      <div>
        <h3 className="mb-1 font-semibold">Backup automatico in iCloud Drive (Comandi)</h3>
        <p className="text-[0.92em] text-muted">
          Ogni giorno l&apos;iPhone (o il Mac) scarica dall&apos;hub Calendario, Attività, Note, Lista della spesa, Le mie pagine e il backup completo, e li salva nella cartella «Hub personale» di iCloud Drive. Funziona da solo, senza aprire l&apos;hub.
        </p>
        {!token ? (
          <button className="btn btn-primary mt-2" onClick={() => setToken(newToken())}>Crea il link personale</button>
        ) : (
          <div className="mt-2 flex flex-col gap-3 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input className="input min-w-0 flex-1 font-mono text-[0.8em]" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link personale per il backup" />
              <button
                className="btn"
                onClick={async () => {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy size={15} /> {copied ? "Copiato" : "Copia"}
              </button>
              <a className="btn" href={link}>Prova a scaricare</a>
            </div>
            <p className="text-[0.85em] text-muted">Il link è segreto come una password: chi lo ha può leggere questi dati. Se lo hai condiviso per sbaglio, <button className="underline" onClick={() => confirm("Creare un nuovo link? Quello vecchio smette di funzionare e va aggiornato nel comando.") && setToken(newToken())}>creane uno nuovo</button> o <button className="underline" onClick={() => setToken(undefined)}>disattivalo</button>.</p>
            <div>
              <p className="font-medium">Come impostarlo su iPhone (una volta sola)</p>
              <ol className="mt-1 list-decimal pl-5 text-[0.92em] leading-relaxed">
                <li>Copia il link qui sopra e mandalo all&apos;iPhone (per esempio con Note o in chat con te stesso).</li>
                <li>Apri l&apos;app <b>Comandi</b> › <b>Automazione</b> › «+» › <b>Ora del giorno</b>: scegli l&apos;ora (es. 7:00), <b>Ogni giorno</b>, e <b>Esegui immediatamente</b>. Tocca Avanti › <b>Nuovo comando vuoto</b>.</li>
                <li>Aggiungi l&apos;azione <b>Ottieni contenuti dell&apos;URL</b> e incolla il link.</li>
                <li>Aggiungi <b>Estrai archivio</b> (prende il file appena scaricato).</li>
                <li>Aggiungi <b>Salva file</b>: tocca la freccia, disattiva «Chiedi dove salvare», scegli iCloud Drive › crea la cartella <b>Hub personale</b>, e attiva <b>Sovrascrivi se il file esiste</b>.</li>
                <li>Tocca Fine. Per provarlo subito apri il comando e premi ▶︎: in File › iCloud Drive › Hub personale trovi i file .md e hub-backup.json.</li>
              </ol>
              <p className="mt-1 text-[0.85em] text-muted">Sul Mac (macOS 26 o successivo) si fa allo stesso modo nell&apos;app Comandi, sezione Automazioni.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
