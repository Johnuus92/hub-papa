"use client";

import { useEffect, useState } from "react";

/** Pagina di arrivo dopo il permesso dato su Whoop (si apre anche in Safari sull'iPhone, senza accesso). */
export default function LinkedResult() {
  const [r, setR] = useState<{ name: string; error: string | null } | null>(null);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- esito letto dall'indirizzo
    setR({ name: sp.get("fonte") === "whoop" ? "Whoop" : "Il dispositivo", error: sp.get("errore") });
  }, []);
  if (!r) return null;
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <span className="text-[3em]" aria-hidden>{r.error ? "⚠️" : "✅"}</span>
      <h1 className="page-title">{r.error ? `${r.name} non è stato collegato` : `${r.name} è collegato`}</h1>
      <p className="max-w-xl text-[1.1em] text-muted">
        {r.error ?? "I dati dell'ultimo mese arrivano nella sezione Salute in pochi secondi. Se sei sull'iPhone, chiudi questa pagina e torna nell'app Hub."}
      </p>
      <a className="btn btn-primary" href="/salute">Vai alla sezione Salute</a>
    </div>
  );
}
