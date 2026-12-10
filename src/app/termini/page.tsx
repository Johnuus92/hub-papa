import type { Metadata } from "next";

export const metadata: Metadata = { title: "Termini · Hub personale" };

export default function Page() {
  return (
    <article className="card space-y-4 leading-relaxed">
      <h1 className="text-[1.6em] font-semibold">Termini di utilizzo</h1>
      <p className="text-muted">Ultimo aggiornamento: 10 dicembre 2026</p>
      <p>Hub personale è un sito gratuito ad uso privato e familiare, offerto così com&apos;è, senza garanzie.</p>
      <ul className="list-disc space-y-1 pl-6">
        <li>Quotazioni, grafici, stime di portafoglio, scadenze fiscali e confronti delle offerte sono indicativi e non costituiscono consulenza finanziaria, fiscale o legale.</li>
        <li>Notizie, video, podcast e audiolibri appartengono ai rispettivi autori ed editori; l&apos;hub ne mostra i contenuti pubblici con il collegamento all&apos;originale.</li>
        <li>Ogni utente è responsabile dei dati che inserisce e dell&apos;uso del proprio account Google.</li>
        <li>Il servizio può cambiare o essere interrotto in qualsiasi momento.</li>
      </ul>
      <p>Per l&apos;uso dei dati personali vedi l&apos;<a className="underline" href="/privacy">informativa sulla privacy</a>.</p>
    </article>
  );
}
