"use client";

import { useState, type FormEvent } from "react";
import { Link2, Loader2, RefreshCw, Unlink } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import type { Shopping } from "@/lib/shopping/useShopping";

async function call(method: string, url: string, body?: unknown) {
  const r = await apiFetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = (await r.json()) as Record<string, unknown> & { error?: string };
  if (!r.ok) throw new Error(j.error || `Errore ${r.status}`);
  return j;
}

/** Collega una lista dell'hub a una lista di Bring!: si legge e si scrive da tutte e due le parti. */
export default function BringLink({ listId, shop, onClose }: { listId: string; shop: Shopping; onClose: () => void }) {
  const linked = shop.bring[listId];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [lists, setLists] = useState<{ uuid: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setMsg("");
    try {
      await f();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const login = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const j = await call("POST", "/api/bring", { list: listId, email, password });
      const ls = (j.lists as { uuid: string; name: string }[]) ?? [];
      if (ls.length === 1) return choose(ls[0].uuid);
      setLists(ls);
    });
  };
  const choose = async (uuid: string) => {
    await call("POST", "/api/bring", { list: listId, email, password, bringList: uuid });
    setPassword("");
    shop.reloadBring();
    const err = await shop.syncBring(listId);
    setMsg(err ? `Collegata, ma la prima sincronizzazione non è riuscita: ${err}` : "Collegata! Gli articoli delle due liste ora sono gli stessi.");
  };

  if (linked)
    return (
      <div className="flex flex-col gap-3 rounded-xl bg-background p-4">
        <p>
          Questa lista è collegata alla lista <b>«{linked}»</b> di Bring. Quello che aggiungi o spunti qui compare nell&apos;app Bring (e su Alexa, con la skill di Bring), e viceversa.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={busy} onClick={() => run(async () => setMsg((await shop.syncBring(listId)) || "Fatto: liste allineate."))}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Sincronizza ora
          </button>
          <button className="btn" disabled={busy} onClick={() => run(async () => { await call("DELETE", `/api/bring?list=${listId}`); shop.reloadBring(); onClose(); })}>
            <Unlink size={16} /> Scollega
          </button>
        </div>
        {msg && <p className="text-[0.9em] text-muted">{msg}</p>}
        <p className="text-[0.8em] text-muted">Bring non offre un collegamento ufficiale: si usa lo stesso dell&apos;integrazione di Home Assistant. Se un giorno smette di funzionare, le liste restano dove sono.</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-background p-4" data-tour="spesa-bring-form">
      <p>Collega questa lista a <b>Bring!</b>, l&apos;app per la spesa: la usi dal telefono e con Alexa, e tutto compare anche qui.</p>
      {lists ? (
        <div className="flex flex-col gap-2">
          <span className="text-[0.9em] font-medium text-muted">Quale lista di Bring?</span>
          <div className="flex flex-wrap gap-2">
            {lists.map((l) => <button key={l.uuid} className="chip" disabled={busy} onClick={() => run(() => choose(l.uuid))}>{l.name}</button>)}
          </div>
        </div>
      ) : (
        <form onSubmit={login} className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-[0.9em] text-muted">
            Email dell&apos;account Bring
            <input className="input text-foreground" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-[0.9em] text-muted">
            Password di Bring
            <input className="input text-foreground" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <button className="btn btn-primary" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />} Collega</button>
        </form>
      )}
      {msg && <p className="text-[0.9em] text-critical">{msg}</p>}
      <p className="text-[0.8em] text-muted">
        Se in Bring sei entrato con Google o Apple, prima imposta una password dall&apos;app Bring (Profilo › Account). La password viene salvata cifrata e serve solo per leggere e scrivere la lista.
      </p>
    </div>
  );
}
