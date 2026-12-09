"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { MODULES } from "@/modules/registry";
import { supabase } from "@/lib/supabase";
import type { FontScale, HubState, SearchEngine, Theme } from "@/lib/types";

export default function Personalizza({ onClose }: { onClose: () => void }) {
  const { state, update } = useHub();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function move(id: string, dir: -1 | 1) {
    update((s) => {
      const layout = [...s.layout];
      const i = layout.findIndex((l) => l.id === id);
      const j = i + dir;
      if (j < 0 || j >= layout.length) return s;
      [layout[i], layout[j]] = [layout[j], layout[i]];
      return { ...s, layout };
    });
  }

  function patchSlot(id: string, patch: Partial<HubState["layout"][number]>) {
    update((s) => ({
      ...s,
      layout: s.layout.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  }

  function setSetting<K extends keyof HubState["settings"]>(k: K, v: HubState["settings"][K]) {
    update((s) => ({ ...s, settings: { ...s.settings, [k]: v } }));
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pers-title"
        tabIndex={-1}
        className="h-full w-full max-w-lg overflow-y-auto bg-surface p-6 shadow-xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-center justify-between">
          <h2 id="pers-title" className="text-[1.5em] font-semibold">Personalizza</h2>
          <button className="btn" onClick={onClose}>Chiudi</button>
        </div>

        <h3 className="mb-2 font-semibold">Riquadri</h3>
        <ul className="mb-8 flex flex-col gap-2">
          {state.layout.map((slot, i) => {
            const mod = MODULES[slot.id];
            if (!mod) return null;
            return (
              <li key={slot.id} className="flex items-center gap-2 rounded-lg border border-line p-2">
                <label className="flex flex-1 items-center gap-2">
                  <input type="checkbox" className="h-5 w-5" checked={slot.visible} onChange={(e) => patchSlot(slot.id, { visible: e.target.checked })} />
                  <span aria-hidden>{mod.icon}</span>
                  <span>
                    <span className="block font-medium">{mod.title}</span>
                    <span className="block text-[0.85em] text-muted">{mod.description}</span>
                  </span>
                </label>
                <select
                  className="input w-auto py-1"
                  value={slot.size}
                  onChange={(e) => patchSlot(slot.id, { size: e.target.value as "piccolo" | "grande" })}
                  aria-label={`Larghezza di ${mod.title}`}
                >
                  <option value="piccolo">Stretto</option>
                  <option value="grande">Largo</option>
                </select>
                <button className="btn-icon" onClick={() => move(slot.id, -1)} disabled={i === 0} aria-label={`Sposta ${mod.title} su`}>▲</button>
                <button className="btn-icon" onClick={() => move(slot.id, 1)} disabled={i === state.layout.length - 1} aria-label={`Sposta ${mod.title} giù`}>▼</button>
              </li>
            );
          })}
        </ul>

        <h3 className="mb-2 font-semibold">Aspetto</h3>
        <div className="mb-8 grid grid-cols-[auto_1fr] items-center gap-3">
          <label htmlFor="nome">Nome nel saluto</label>
          <input id="nome" className="input" value={state.settings.userName} onChange={(e) => setSetting("userName", e.target.value)} placeholder="Es. Papà" />
          <label htmlFor="testo">Dimensione testo</label>
          <select id="testo" className="input" value={state.settings.fontScale} onChange={(e) => setSetting("fontScale", e.target.value as FontScale)}>
            <option value="normale">Normale</option>
            <option value="grande">Grande</option>
            <option value="molto-grande">Molto grande</option>
          </select>
          <label htmlFor="tema">Tema</label>
          <select id="tema" className="input" value={state.settings.theme} onChange={(e) => setSetting("theme", e.target.value as Theme)}>
            <option value="chiaro">Chiaro</option>
            <option value="scuro">Scuro</option>
          </select>
          <label htmlFor="motore">Motore di ricerca</label>
          <select id="motore" className="input" value={state.settings.searchEngine} onChange={(e) => setSetting("searchEngine", e.target.value as SearchEngine)}>
            <option value="google">Google</option>
            <option value="duckduckgo">DuckDuckGo</option>
            <option value="bing">Bing</option>
          </select>
        </div>

        <Account />
        <Backup />
      </div>
    </div>
  );
}

function Account() {
  const { session, cloudEnabled, syncStatus } = useHub();
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");

  if (!cloudEnabled || !supabase) {
    return (
      <section className="mb-8">
        <h3 className="mb-2 font-semibold">Salvataggio</h3>
        <p className="text-muted">Le impostazioni sono salvate in questo browser.</p>
      </section>
    );
  }

  async function login(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase!.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    setMsg(error ? `Errore: ${error.message}` : "Controlla la mail: ti abbiamo inviato un link per entrare.");
  }

  return (
    <section className="mb-8">
      <h3 className="mb-2 font-semibold">Account e sincronizzazione</h3>
      {session ? (
        <div className="flex flex-col gap-2">
          <p>Accesso come <strong>{session.user.email}</strong>. Stato: {syncStatus}.</p>
          <button className="btn self-start" onClick={() => supabase!.auth.signOut()}>Esci</button>
        </div>
      ) : (
        <form onSubmit={login} className="flex flex-col gap-2">
          <p className="text-muted">Entra con la mail per ritrovare le impostazioni su ogni dispositivo.</p>
          <div className="flex gap-2">
            <input type="email" required className="input flex-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@esempio.it" aria-label="Email" />
            <button className="btn btn-primary" type="submit">Invia link</button>
          </div>
          {msg && <p>{msg}</p>}
        </form>
      )}
    </section>
  );
}

function Backup() {
  const { state, update } = useHub();
  const [msg, setMsg] = useState("");

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importJson(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as HubState;
      if (data.version !== 1 || !Array.isArray(data.layout)) throw new Error();
      update(() => data);
      setMsg("Backup ripristinato.");
    } catch {
      setMsg("File non valido.");
    }
  }

  return (
    <section>
      <h3 className="mb-2 font-semibold">Backup</h3>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={exportJson}>Scarica backup</button>
        <label className="btn cursor-pointer">
          Ripristina backup
          <input type="file" accept="application/json" className="sr-only" onChange={importJson} />
        </label>
      </div>
      {msg && <p className="mt-2">{msg}</p>}
    </section>
  );
}
