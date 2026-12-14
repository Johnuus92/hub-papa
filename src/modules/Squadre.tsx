"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useHub } from "@/lib/store";
import { teamPage } from "@/lib/sportdata";
import { matchHref, teamHref } from "@/lib/sportdata/links";
import type { Ev } from "@/lib/sportdata/model";
import { Crest, LiveDot } from "@/components/sport/MatchRow";

interface Row {
  id: string;
  last?: Ev;
  next?: Ev;
}

const TTL = 10 * 60 * 1000;
const KEY = "hub:squadre-home";

/** Ultimo risultato e prossima partita di una squadra preferita (in memoria per 10 minuti). */
async function load(id: string): Promise<Row> {
  try {
    const all = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<
      string,
      { at: number; row: Row }
    >;
    const hit = all[id];
    if (hit && Date.now() - hit.at < TTL) return hit.row;
  } catch {
    /* cache illeggibile: si ricarica */
  }
  const p = await teamPage(id);
  const row: Row = { id, last: p.last[0], next: p.next[0] };
  try {
    const all = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<
      string,
      { at: number; row: Row }
    >;
    all[id] = { at: Date.now(), row };
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* spazio pieno: pazienza */
  }
  return row;
}

const when = (e: Ev) => {
  const d = new Date(e.date);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86400000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = d.toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (same(d, today)) return `Oggi ${time}`;
  if (same(d, tomorrow)) return `Domani ${time}`;
  return `${d.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })} ${time}`;
};

/** Riga di una partita vista dalla parte della squadra: avversario, casa/trasferta, punteggio. */
function Line({
  e,
  team,
  label,
}: {
  e: Ev;
  team: { id: string; name: string };
  label: string;
}) {
  // ESPN non dà l'id delle squadre nel calendario: si riconosce dal nome (anche solo l'ultima parola, es. «Chiefs»)
  const norm = (x: string) => x.toLowerCase().trim();
  const word = norm(team.name).split(" ").pop() ?? "";
  const isMe = (x: Ev["home"]) =>
    (!!x.id && x.id === team.id) ||
    norm(x.name) === norm(team.name) ||
    (!!word && norm(x.name).includes(word));
  const home = isMe(e.home) && !(e.away.id === team.id);
  const opp = home ? e.away : e.home;
  const mine = home ? e.home : e.away;
  const live = e.state === "in";
  const result =
    e.state !== "pre" && mine.score != null && opp.score != null
      ? Number(mine.score) > Number(opp.score)
        ? "V"
        : Number(mine.score) < Number(opp.score)
          ? "S"
          : "P"
      : "";
  const color =
    result === "V"
      ? "bg-green-600"
      : result === "S"
        ? "bg-red-600"
        : "bg-gray-500";
  return (
    <Link
      href={matchHref(e.id)}
      className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-[0.92em] hover:bg-hover"
    >
      <span className="w-16 shrink-0 text-[0.85em] text-muted">{label}</span>
      <Crest src={opp.logo} name={opp.name} size={18} />
      <span className="min-w-0 flex-1 truncate">
        {home ? "vs" : "@"} {opp.name}
      </span>
      {e.state === "pre" ? (
        <span className="shrink-0 text-[0.85em] tabular-nums text-muted">
          {when(e)}
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-1.5 font-semibold tabular-nums">
          {live && <LiveDot />}
          {mine.score}-{opp.score}
          {!live && result && (
            <span
              className={`flex h-5 w-5 items-center justify-center rounded text-[0.75em] text-white ${color}`}
            >
              {result}
            </span>
          )}
        </span>
      )}
    </Link>
  );
}

/** Riquadro della home: risultati e prossime partite delle squadre con la stella. */
export default function Squadre() {
  const { state } = useHub();
  const teams = (state.sport.favs ?? []).filter((f) => f.kind === "team");
  const ids = teams.map((t) => t.id).join(",");
  const [rows, setRows] = useState<Record<string, Row | "err">>({});

  useEffect(() => {
    if (!ids) return;
    let dead = false;
    const run = () =>
      ids.split(",").forEach((id) =>
        load(id)
          .then((r) => !dead && setRows((s) => ({ ...s, [id]: r })))
          .catch(() => !dead && setRows((s) => ({ ...s, [id]: "err" }))),
      );
    run();
    const t = setInterval(run, TTL);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [ids]);

  if (!teams.length)
    return (
      <p className="text-muted">
        Tocca la stella accanto a una squadra nella sezione{" "}
        <Link href="/sport" className="underline">
          Sport
        </Link>{" "}
        e qui vedrai il suo ultimo risultato e la prossima partita.
      </p>
    );

  // prima le squadre che giocano prima
  const order = [...teams].sort((a, b) => {
    const ra = rows[a.id],
      rb = rows[b.id];
    const da = ra && ra !== "err" ? (ra.next?.date ?? "9") : "9";
    const db = rb && rb !== "err" ? (rb.next?.date ?? "9") : "9";
    return da.localeCompare(db);
  });

  return (
    <div className="@container">
      <ul className="grid gap-3 @3xl:grid-cols-2">
        {order.map((t) => {
          const r = rows[t.id];
          return (
            <li
              key={t.id}
              className="flex flex-col gap-0.5 rounded-xl border border-line p-2"
            >
              <Link
                href={teamHref(t.id)}
                className="flex items-center gap-2 px-1.5 font-semibold hover:underline"
              >
                <Crest src={t.logo} name={t.name} size={22} />
                <span className="truncate">{t.name}</span>
              </Link>
              {!r && <p className="px-1.5 text-[0.85em] text-muted">Carico…</p>}
              {r === "err" && (
                <p className="px-1.5 text-[0.85em] text-muted">
                  Dati non disponibili ora.
                </p>
              )}
              {r && r !== "err" && (
                <>
                  {r.last && <Line e={r.last} team={t} label="Ultima" />}
                  {r.next && (
                    <Line
                      e={r.next}
                      team={t}
                      label={r.next.state === "in" ? "In corso" : "Prossima"}
                    />
                  )}
                  {!r.last && !r.next && (
                    <p className="px-1.5 text-[0.85em] text-muted">
                      Nessuna partita in calendario.
                    </p>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
