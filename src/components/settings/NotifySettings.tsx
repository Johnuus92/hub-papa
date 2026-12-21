"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing, CheckCircle2, XCircle } from "lucide-react";
import { useHub } from "@/lib/store";
import { alertUser } from "@/lib/moments";
import { chime } from "@/lib/sound";

type Perm = NotificationPermission | "assente";
const read = (): Perm => (typeof window !== "undefined" && "Notification" in window ? Notification.permission : "assente");

/** Impostazioni › Notifiche (sito): avvisi del computer, suoni e dove si sceglie il resto. */
export default function NotifySettings() {
  const { state, update } = useHub();
  const [perm, setPerm] = useState<Perm>(read);
  const sound = state.settings.chatSound !== false;
  const ask = async () => setPerm(await Notification.requestPermission());
  const test = () => {
    alertUser({ kind: "info", title: "Prova: così arrivano gli avvisi", body: "In alto nell'hub e, con l'hub in un'altra scheda, come notifica del computer.", tag: `prova:${Date.now()}` });
    if (sound) chime();
  };
  return (
    <>
      <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
        <span className="flex items-center gap-2 font-medium">
          {perm === "granted" ? <CheckCircle2 size={18} className="text-primary" /> : perm === "denied" ? <XCircle size={18} className="text-critical" /> : <BellRing size={18} className="text-muted" />}
          {perm === "granted" ? "Notifiche del computer attive" : perm === "denied" ? "Notifiche del computer bloccate" : perm === "assente" ? "Questo browser non mostra notifiche" : "Notifiche del computer spente"}
        </span>
        <span className="text-[0.9em] text-muted">
          {perm === "granted"
            ? "Con l'hub aperto in un'altra scheda o ridotto a icona, avvisi, messaggi e scadenze arrivano come notifica del computer."
            : perm === "denied"
              ? "Per riattivarle clicca il lucchetto a sinistra dell'indirizzo, metti «Notifiche: Consenti» e ricarica la pagina."
              : "Con l'hub aperto gli avvisi compaiono comunque in alto. Attivale per riceverli anche quando guardi un'altra scheda."}
        </span>
        <div className="flex flex-wrap gap-2">
          {perm === "default" && <button className="btn btn-primary" onClick={() => void ask()}>Attiva le notifiche</button>}
          <button className="btn" onClick={test}>Manda un avviso di prova</button>
        </div>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="h-4 w-4" checked={sound} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, chatSound: e.target.checked } }))} />
        Suono quando arriva un messaggio in chat
      </label>
      <div className="flex flex-col gap-1 text-[0.92em] text-muted">
        <span>Le altre scelte stanno vicino a ciò che riguardano:</span>
        <span>· scadenze, cedole e festività automatiche: <Link className="text-primary hover:underline" href="/impostazioni#scadenze">Scadenze e festività</Link></span>
        <span>· partite e squadre: <Link className="text-primary hover:underline" href="/impostazioni#sport">Sport</Link></span>
        <span>· silenziare tutto per un po&apos;: lo stato «Non disturbare» in <Link className="text-primary hover:underline" href="/chat">Chat</Link></span>
        <span>· sull&apos;iPhone: nell&apos;app, Impostazioni › Notifiche (avvisi anche ad app chiusa)</span>
      </div>
    </>
  );
}
