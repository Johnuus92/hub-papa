"use client";

import Link from "next/link";
import type { MatchDetail, MissingPlayer } from "@/lib/sport";
import { linkable, playerHref } from "@/lib/sportdata/links";
import { Crest } from "../MatchRow";

const ICON: Record<MissingPlayer["kind"], string> = { infortunio: "✚", squalifica: "▮", altro: "•" };

export function MissingList({ list, title }: { list: MissingPlayer[]; title?: string }) {
  if (!list.length) return <p className="text-[0.9em] text-muted">Nessun indisponibile segnalato.</p>;
  return (
    <ul className="flex flex-col">
      {title && <li className="mb-1 font-medium">{title}</li>}
      {list.map((x) => (
        <li key={x.name} className="flex items-center gap-2.5 border-t border-line/60 py-1.5">
          {x.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto del giocatore
            <img src={x.photo} alt="" className="h-8 w-8 shrink-0 rounded-full bg-hover object-cover" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
          ) : (
            <span className="h-8 w-8 shrink-0 rounded-full bg-hover" />
          )}
          <span className="min-w-0 flex-1">
            {x.id && linkable(x.id) ? <Link href={playerHref(x.id)} className="block truncate font-medium hover:underline">{x.name}</Link> : <span className="block truncate font-medium">{x.name}</span>}
            <span className="block truncate text-[0.82em] text-muted">
              {x.reason}
              {x.until ? ` · rientro previsto ${new Date(x.until * 1000).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}` : ""}
            </span>
          </span>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[0.75em] font-bold ${x.doubt ? "bg-amber-100 text-amber-800" : x.kind === "squalifica" ? "bg-red-100 text-red-800" : "bg-rose-100 text-rose-800"}`}
          >
            <span aria-hidden>{ICON[x.kind]}</span>
            {x.doubt ? "In dubbio" : x.kind === "squalifica" ? "Squalificato" : x.kind === "infortunio" ? "Infortunato" : "Assente"}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Indisponibili delle due squadre (infortunati, squalificati, in dubbio). */
export default function Missing({ m }: { m: MatchDetail }) {
  const list = m.missing ?? [];
  if (!list.length) return null;
  return (
    <section className="card">
      <h2 className="mb-3 font-semibold">Indisponibili</h2>
      <div className="grid gap-5 md:grid-cols-2">
        {(["home", "away"] as const).map((s) => (
          <div key={s}>
            <h3 className="mb-1 flex items-center gap-2 font-medium">
              <Crest src={m[s].logo} name={m[s].name} size={20} /> {m[s].name}
            </h3>
            <MissingList list={list.filter((x) => x.side === s)} />
          </div>
        ))}
      </div>
    </section>
  );
}
