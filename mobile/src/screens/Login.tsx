"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";

/** Accesso: lo stesso account dell'app web (Google), quindi gli stessi dati. */
export default function Login() {
  const { signInWithGoogle, signInWithPassword } = useHub();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [more, setMore] = useState(false);

  async function withPassword(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setErr("");
    const e = await signInWithPassword(email, pwd);
    if (e) setErr(e);
    setBusy(false);
  }
  async function go() {
    setBusy(true);
    setErr("");
    const e = await signInWithGoogle();
    if (e) {
      setErr(e);
      setBusy(false);
    }
  }

  return (
    <main className="fixed inset-0 flex flex-col overflow-y-auto bg-ios-bg px-6" style={{ paddingTop: "calc(var(--safe-top) + 12vh)", paddingBottom: "calc(var(--safe-bottom) + 24px)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width={96} height={96} className="anim-pop mx-auto rounded-[22px] shadow-lg" />
      <h1 className="mt-6 text-center t-title1">Benvenuto nell&apos;Hub</h1>
      <p className="mx-auto mt-2 max-w-xs text-center t-callout text-ios-label2">Agenda, notizie, mercati, sport e musica in un posto solo. Entra con lo stesso account che usi sul computer.</p>
      <div className="mt-auto flex flex-col gap-3 pt-10">
        <button className="btn-filled w-full !bg-ios-label !text-ios-bg" onClick={go} disabled={busy}>
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          {busy && !more ? "Apro Google…" : "Continua con Google"}
        </button>
        {err && (
          <p className="text-center t-sub text-ios-red" role="alert">
            {err}
          </p>
        )}
        {!more ? (
          <button className="btn-plain py-2 t-callout" onClick={() => setMore(true)}>
            Accedi con email e password
          </button>
        ) : (
          <form onSubmit={withPassword} className="anim-fade mt-1 flex flex-col gap-3">
            <div className="list !mx-0">
              <input className="row ios-field" type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" required />
              <input className="row ios-field" type="password" autoComplete="current-password" placeholder="Password" value={pwd} onChange={(e) => setPwd(e.target.value)} aria-label="Password" required />
            </div>
            <button className="btn-filled" disabled={busy}>
              {busy ? "Accesso…" : "Accedi"}
            </button>
          </form>
        )}
        <p className="mt-3 text-center t-foot text-ios-label2">Se dopo Google l&apos;app resta su una pagina bianca, chiudila e riaprila dalla schermata Home.</p>
      </div>
    </main>
  );
}
