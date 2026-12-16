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
  const remLink = token ? `${origin}/api/promemoria?t=${token}` : "";
  const noteLink = token ? `${origin}/api/note?t=${token}` : "";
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

      <div data-tour="promemoria-apple">
        <h3 className="mb-1 font-semibold">Attività in Promemoria (Comandi)</h3>
        <p className="text-[0.92em] text-muted">
          Gli eventi vanno nel calendario; le attività invece le copia l&apos;iPhone nell&apos;app <b>Promemoria</b>, in una lista «Hub personale», con data, ora e note. Apple non permette di farlo direttamente, quindi lo fa un Comando, quante volte vuoi al giorno. Non crea doppioni.
        </p>
        {!token ? (
          <button className="btn btn-primary mt-2" onClick={() => setToken(newToken())}>Crea il link personale</button>
        ) : (
          <div className="mt-2 flex flex-col gap-3 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input className="input min-w-0 flex-1 font-mono text-[0.8em]" readOnly value={remLink} onFocus={(e) => e.target.select()} aria-label="Link personale per i Promemoria" />
              <button className="btn" onClick={() => void navigator.clipboard.writeText(remLink)}>
                <Copy size={15} /> Copia
              </button>
            </div>
            <div>
              <p className="font-medium">Come impostarlo su iPhone (una volta sola)</p>
              <ol className="mt-1 list-decimal pl-5 text-[0.92em] leading-relaxed">
                <li>In <b>Promemoria</b> crea una lista chiamata <b>Hub personale</b>.</li>
                <li>In <b>Comandi</b> › <b>Automazione</b> › «+» › <b>Ora del giorno</b>: scegli l&apos;ora, <b>Ogni giorno</b>, <b>Esegui immediatamente</b> › Avanti › <b>Nuovo comando vuoto</b>.</li>
                <li>Aggiungi <b>Ottieni contenuti dell&apos;URL</b> e incolla il link qui sopra.</li>
                <li>Aggiungi <b>Ripeti con ogni elemento</b> (in Contenuti dell&apos;URL).</li>
                <li>Dentro la ripetizione aggiungi <b>Trova promemoria</b> › «Aggiungi filtro» › <b>Note</b> <b>contiene</b> › tocca il campo › <b>Elemento della ripetizione</b> › scrivi la chiave <b>chiave</b>.</li>
                <li>Sotto aggiungi <b>Se</b> › Promemoria › <b>non ha alcun valore</b>. Dentro il «Se»: <b>Aggiungi nuovo promemoria</b> con titolo = Elemento della ripetizione › chiave <b>titolo</b>, lista <b>Hub personale</b>; tocca «Mostra altro» e metti Note = chiave <b>note</b> e Data = chiave <b>scadenza</b>.</li>
                <li>Tocca Fine e premi ▶︎ per provarlo.</li>
              </ol>
              <p className="mt-2 text-[0.92em]">
                <b>Più volte al giorno:</b> ripeti il passo 2 con altri orari (es. 8, 12, 16, 20), oppure scegli <b>App</b> › Promemoria › <b>È aperta</b>, così si aggiorna proprio quando apri Promemoria. Costa pochissimo: una piccola richiesta al sito.
              </p>
              <p className="mt-1 text-[0.85em] text-muted">
                Copia in un senso solo: quello che spunti in Promemoria non torna nell&apos;hub (Apple non lo permette). Per avere anche le spunte nei due sensi usa Google Tasks dal collegamento Google.
              </p>
            </div>
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-1 font-semibold">Note dell&apos;hub in Note di Apple (Comandi)</h3>
        <p className="text-[0.92em] text-muted">
          Copia le note dell&apos;hub nell&apos;app <b>Note</b>, cartella «Hub personale». Quando una nota cambia, la copia vecchia va nella cartella «Hub personale (vecchie)» e arriva quella aggiornata. Copia in un senso solo: quello che scrivi in Note non torna nell&apos;hub (Apple non lo permette).
        </p>
        {token && (
          <div className="mt-2 flex flex-col gap-3 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input className="input min-w-0 flex-1 font-mono text-[0.8em]" readOnly value={noteLink} onFocus={(e) => e.target.select()} aria-label="Link personale per Note" />
              <button className="btn" onClick={() => void navigator.clipboard.writeText(noteLink)}>
                <Copy size={15} /> Copia
              </button>
            </div>
            <ol className="list-decimal pl-5 text-[0.92em] leading-relaxed">
              <li>In <b>Note</b> crea due cartelle: <b>Hub personale</b> e <b>Hub personale (vecchie)</b>.</li>
              <li>Puoi usare la stessa automazione dei Promemoria: in fondo, fuori dalla prima ripetizione, aggiungi <b>Ottieni contenuti dell&apos;URL</b> con questo link e <b>Ripeti con ogni elemento</b>.</li>
              <li>Dentro: <b>Trova note</b> › filtro <b>Corpo</b> <b>contiene</b> › Elemento della ripetizione › chiave <b>versione</b>.</li>
              <li>Poi <b>Se</b> › Note › <b>non ha alcun valore</b>. Dentro il «Se»: <b>Trova note</b> con Corpo contiene chiave <b>chiave</b> e Cartella è <b>Hub personale</b> › <b>Sposta note</b> nella cartella <b>Hub personale (vecchie)</b> › <b>Crea nota</b> con il testo = chiave <b>testo</b>, cartella <b>Hub personale</b>.</li>
              <li>Tocca Fine e premi ▶︎ per provarlo.</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
