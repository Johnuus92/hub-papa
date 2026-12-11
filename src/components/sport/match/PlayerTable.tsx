"use client";

import { useState } from "react";
import Link from "next/link";
import type { MatchDetail, MatchPlayer } from "@/lib/sport";
import { linkable, playerHref } from "@/lib/sportdata/links";
import { Crest } from "../MatchRow";
import { Rating } from "./bits";

/** Tutte le statistiche di tutti i giocatori della partita, in una tabella ordinabile (calcio). */
export default function PlayerTable({ m, photos }: { m: MatchDetail; photos: Record<string, string> }) {
  const [side, setSide] = useState<"home" | "away" | "all">("all");
  const [sort, setSort] = useState("Voto");
  const rows: { p: MatchPlayer; side: "home" | "away" }[] = m.lineups.flatMap((l) => [...l.starters, ...l.bench].map((p) => ({ p, side: l.side as "home" | "away" })));
  const played = rows.filter((r) => r.p.starter || r.p.subIn !== undefined || r.p.stats.length > 0);
  const cols = [...new Set(played.flatMap((r) => r.p.stats.map((s) => s.label)))];
  const num = (r: { p: MatchPlayer }, c: string) => (c === "Voto" ? (r.p.rating ?? -1) : parseFloat(String(r.p.stats.find((s) => s.label === c)?.value ?? "").replace(",", ".")) || 0);
  const list = played.filter((r) => side === "all" || r.side === side).sort((a, b) => num(b, sort) - num(a, sort));
  if (!played.length) return <p className="card text-muted">Statistiche dei giocatori non disponibili.</p>;
  return (
    <section className="card flex flex-col gap-3 p-3">
      <div className="flex flex-wrap gap-2 px-1">
        <button className={`chip ${side === "all" ? "chip-active" : ""}`} onClick={() => setSide("all")}>Tutti</button>
        {(["home", "away"] as const).map((s) => (
          <button key={s} className={`chip flex items-center gap-2 ${side === s ? "chip-active" : ""}`} onClick={() => setSide(s)}>
            <Crest src={m[s].logo} name={m[s].name} size={18} /> {m[s].name}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[0.9em] tabular-nums">
          <thead className="text-[0.75em] text-muted">
            <tr>
              <th className="sticky left-0 bg-surface px-2 py-1 text-left font-medium">Giocatore</th>
              {["Voto", ...cols].map((c) => (
                <th key={c} className="px-1.5 text-right font-medium">
                  <button className={`max-w-[6rem] whitespace-normal leading-tight hover:text-foreground ${sort === c ? "text-foreground underline" : ""}`} onClick={() => setSort(c)}>{c}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map(({ p, side: sd }) => (
              <tr key={sd + p.id} className="border-t border-line/60">
                <td className="sticky left-0 bg-surface px-2 py-1.5">
                  <span className="flex min-w-[11rem] items-center gap-2">
                    <Crest src={m[sd].logo} name={m[sd].name} size={16} />
                    {(p.photo ?? photos[p.name]) ? (
                      // eslint-disable-next-line @next/next/no-img-element -- foto del giocatore
                      <img src={p.photo ?? photos[p.name]} alt="" className="h-7 w-7 shrink-0 rounded-full bg-hover object-cover object-top" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                    ) : null}
                    {linkable(p.id) ? <Link href={playerHref(p.id)} className="truncate font-medium hover:underline">{p.name}</Link> : <span className="truncate font-medium">{p.name}</span>}
                  </span>
                </td>
                <td className="px-1.5 text-right"><Rating r={p.rating} small /></td>
                {cols.map((c) => <td key={c} className="px-1.5 text-right">{p.stats.find((s) => s.label === c)?.value ?? "–"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-1 text-[0.78em] text-muted">Tocca un&apos;intestazione per ordinare. Dati di Sofascore e ESPN uniti.</p>
    </section>
  );
}
