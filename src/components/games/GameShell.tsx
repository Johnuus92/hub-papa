"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChevronLeft, Copy, Share2 } from "lucide-react";
import { dayNumber, GAMES } from "@/lib/games/daily";
import type { GameId, GameResult } from "@/lib/types";

export function whatsappShare(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Cornice comune: titolo, numero del giorno, risultato e condivisione. */
export default function GameShell({ game, day, result, extra, children, aside }: { game: GameId; day: string; result: GameResult | null; extra?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  const g = GAMES[game];
  return (
    <div className="page">
      <Link href="/giochi" className="mb-3 inline-flex items-center gap-1 text-muted hover:text-foreground"><ChevronLeft size={16} /> Giochi</Link>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-3"><g.icon size={30} className="text-primary" aria-hidden /> {g.title}</h1>
          <p className="text-muted">{day && `N° ${dayNumber(day)} · ${new Date(day + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}`} · {g.desc}</p>
        </div>
        {extra}
      </header>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">{children}</div>
        <aside className="flex flex-col gap-4">
          {result && <ResultCard result={result} />}
          {aside}
        </aside>
      </div>
    </div>
  );
}

export function ResultCard({ result }: { result: GameResult }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="card flex flex-col gap-3">
      <div className="text-[1.3em] font-bold">{result.solved ? "Fatto!" : "Sarà per domani"}</div>
      <div className="flex items-baseline gap-2">
        <span className="text-[2.4em] font-bold leading-none text-primary">{result.points}</span>
        <span className="text-muted">punti su 6</span>
      </div>
      <pre className="whitespace-pre-wrap font-sans text-[0.95em] leading-snug">{result.share}</pre>
      <div className="flex flex-wrap gap-2">
        <a className="btn btn-primary" href={whatsappShare(result.share)} target="_blank" rel="noreferrer"><Share2 size={16} /> Condividi su WhatsApp</a>
        <button className="btn" onClick={() => { navigator.clipboard.writeText(result.share); setCopied(true); }}><Copy size={16} /> {copied ? "Copiato" : "Copia"}</button>
      </div>
      <Link href="/giochi#classifica" className="text-[0.9em] text-muted hover:underline">Vedi la classifica della settimana</Link>
    </section>
  );
}
