"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/apiFetch";
import { refreshGoogleStatus } from "@/lib/google-client";

export default function GoogleCallback() {
  const router = useRouter();
  const [msg, setMsg] = useState("Collego l'account Google…");
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const sp = new URLSearchParams(window.location.search);
    const code = sp.get("code");
    const state = sp.get("state");
    const err = sp.get("error");
    const back = sessionStorage.getItem("hub-google-return") || "/posta";
    if (err) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- esito del ritorno da Google
      setMsg(err === "access_denied" ? "Collegamento annullato." : `Google ha risposto: ${err}`);
      return;
    }
    if (!code || !state || state !== sessionStorage.getItem("hub-google-state")) {
      setMsg("Richiesta non valida. Riprova dal pulsante “Collega Google”.");
      return;
    }
    sessionStorage.removeItem("hub-google-state");
    const kind = sessionStorage.getItem("hub-google-kind") === "youtube" ? "youtube" : "main";
    sessionStorage.removeItem("hub-google-kind");
    apiFetch("/api/google/exchange", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, kind }) })
      .then(async (r) => {
        const d = (await r.json()) as { email?: string; error?: string };
        if (!r.ok) throw new Error(d.error ?? "Errore");
        await refreshGoogleStatus();
        setMsg(`Collegato ${d.email ?? ""}. Ti riporto indietro…`);
        setTimeout(() => router.replace(back), 1200);
      })
      .catch((e: Error) => setMsg(`Non riesco a collegare l'account: ${e.message}`));
  }, [router]);

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="card">
        <p>{msg}</p>
      </div>
    </div>
  );
}
