import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy · Hub personale" };

export default function Page() {
  return (
    <article className="card space-y-4 leading-relaxed">
      <h1 className="text-[1.6em] font-semibold">Informativa sulla privacy</h1>
      <p className="text-muted">Ultimo aggiornamento: 10 dicembre 2026</p>
      <p>
        Hub personale è un sito ad uso privato e familiare, non commerciale. Non vende dati, non mostra pubblicità e non usa
        strumenti di tracciamento o profilazione di terze parti.
      </p>
      <h2 className="text-[1.2em] font-semibold">Dati trattati</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li><strong>Account</strong>: con l&apos;accesso Google vengono ricevuti nome, indirizzo email e foto del profilo, usati solo per riconoscere l&apos;utente.</li>
        <li><strong>Contenuti inseriti</strong>: impostazioni, note, scadenze, budget e portafogli sono salvati nel database del sito (Supabase) e sono visibili solo all&apos;utente che li ha inseriti.</li>
        <li>
          <strong>Gmail e Google Calendar</strong> (solo se l&apos;utente sceglie &laquo;Collega Google&raquo;): la posta viene letta in sola lettura e mostrata
          all&apos;utente stesso; il calendario viene letto e vi vengono scritti solo gli eventi creati dall&apos;utente nell&apos;hub. Il contenuto delle email
          non viene salvato. Il token di accesso è conservato cifrato e si può revocare in ogni momento con &laquo;Scollega&raquo; o da
          myaccount.google.com/permissions.
        </li>
      </ul>
      <h2 className="text-[1.2em] font-semibold">Uso dei dati Google</h2>
      <p>
        L&apos;uso e il trasferimento a qualsiasi altra app delle informazioni ricevute dalle API di Google rispettano le{" "}
        <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>,
        inclusi i requisiti di Uso limitato. I dati non vengono ceduti a terzi né usati per addestrare modelli di intelligenza artificiale.
      </p>
      <h2 className="text-[1.2em] font-semibold">Servizi esterni</h2>
      <p>
        Il sito è ospitato da Vercel e il database da Supabase. Per notizie, meteo, quotazioni e traduzioni il server interroga servizi pubblici
        (per esempio Open-Meteo, Yahoo Finance, DeepL) senza inviare dati personali.
      </p>
      <h2 className="text-[1.2em] font-semibold">Cancellazione</h2>
      <p>
        L&apos;utente può scollegare Google in qualsiasi momento ed esportare i propri dati da &laquo;Impostazioni&raquo;. Per cancellare l&apos;account e
        tutti i dati basta chiederlo al gestore del sito.
      </p>
    </article>
  );
}
