"use client";

import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { connectGoogle, useGoogleStatus } from "@/lib/google-client";

/** Riquadro per collegare o scollegare Gmail e Google Calendar. */
export default function ConnectGoogle({ what }: { what: string }) {
  const { status, disconnect } = useGoogleStatus();
  const [err, setErr] = useState("");
  if (!status) return <p className="text-muted">Verifico il collegamento Google…</p>;
  if (!status.configured)
    return <p className="text-muted">Il collegamento con Google non è ancora attivo su questo sito: va configurato una volta (vedi la guida “Collega Google”).</p>;
  if (status.connected)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5"><CircleCheck size={16} className="text-green-600" /> Collegato a <strong>{status.email}</strong></span>
        <button className="btn py-1" onClick={() => disconnect()}>Scollega</button>
        {!status.tasks && (
          <p className="w-full rounded-xl bg-hover p-3 text-[0.92em]">
            Novità: le attività ora vanno in <b>Google Tasks</b> (e non più nel calendario). Serve un permesso in più:{" "}
            <button className="underline" onClick={() => connectGoogle(window.location.pathname).catch((e: Error) => setErr(e.message))}>ricollega Google</button>.
            {err && <span className="block text-critical">{err}</span>}
          </p>
        )}
      </div>
    );
  return (
    <div className="flex flex-col items-start gap-2">
      <p>Collega il tuo account Google per vedere {what} nell&apos;hub.</p>
      <button className="btn btn-primary" onClick={() => connectGoogle().catch((e: Error) => setErr(e.message))}>Collega Google</button>
      <p className="text-[0.85em] text-muted">
        Google mostrerà un avviso “app non verificata”: è normale per un sito personale. Premi “Avanzate” e poi “Vai a hub”. L&apos;hub legge la posta, non la invia e non la cancella.
      </p>
      {err && <p className="text-critical">{err}</p>}
    </div>
  );
}
