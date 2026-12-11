"use client";

import { useEffect, useMemo, useState } from "react";
import { useHub } from "@/lib/store";
import type { TableX } from "@/lib/sportdata/model";
import { LEAGUES, followedLeagues, leagueOf, type F1Standings, type StandingTable } from "@/lib/sport";
import Link from "next/link";
import { Crest } from "./MatchRow";
import { linkable, teamHref } from "@/lib/sportdata/links";
import { json } from "./useSport";

// competizioni a eliminazione diretta o amichevoli: niente classifica
export const NO_TABLE = new Set(["ita.coppa_italia", "ita.super_cup", "fifa.friendly"]);

/** Classifiche con zone (Champions, retrocessione…) e squadre preferite evidenziate; Formula 1 piloti e costruttori. */
export default function StandingsTab() {
  const { state } = useHub();
  const fav = useMemo(() => new Set(state.sport.teams.map((t) => t.id)), [state.sport.teams]);
  const followed = followedLeagues(state).filter((l) => !NO_TABLE.has(l));
  const [league, setLeague] = useState(() => followed[0] ?? (state.sport.f1 ? "f1" : "ita.1"));
  const [tables, setTables] = useState<StandingTable[] | null>(null);
  const [f1, setF1] = useState<F1Standings | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let dead = false;
    const req = league === "f1" ? json<F1Standings>("/api/sport?op=f1standings") : json<StandingTable[]>(`/api/sport?op=standings&league=${encodeURIComponent(league)}`);
    req
      .then((d) => {
        if (dead) return;
        if (league === "f1") setF1(d as F1Standings);
        else setTables(d as StandingTable[]);
        setErr("");
      })
      .catch((e: Error) => !dead && setErr(e.message));
    return () => {
      dead = true;
    };
  }, [league]);

  const choose = (l: string) => {
    setLeague(l);
    setTables(null);
    setF1(null);
    setErr("");
  };
  const others = LEAGUES.filter((l) => !NO_TABLE.has(l.slug) && !followed.includes(l.slug));
  const quick = [...followed, ...(state.sport.f1 ? ["f1"] : [])];

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-wrap items-center gap-2 p-3">
        {quick.map((l) => (
          <button key={l} className={`chip ${league === l ? "chip-active" : ""}`} onClick={() => choose(l)}>
            {l === "f1" ? "Formula 1" : leagueOf(l)?.name}
          </button>
        ))}
        <select className="input py-1" value={quick.includes(league) ? "" : league} onChange={(e) => e.target.value && choose(e.target.value)} aria-label="Altre competizioni">
          <option value="">Altre competizioni…</option>
          {others.map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}
          {!state.sport.f1 && <option value="f1">Formula 1</option>}
        </select>
      </section>

      {err && <p className="card text-muted">{err}</p>}
      {!err && league !== "f1" && !tables && <p className="card text-muted">Carico la classifica…</p>}
      {!err && league === "f1" && !f1 && <p className="card text-muted">Carico la classifica…</p>}

      {league !== "f1" && tables && (
        <div className={`grid gap-4 ${tables.length > 1 ? "xl:grid-cols-2" : "max-w-5xl"}`}>
          {tables.map((t) => <Table key={t.name} t={t} fav={fav} multi={tables.length > 1} />)}
        </div>
      )}
      {league === "f1" && f1 && (
        <div className="grid gap-4 xl:grid-cols-2">
          <section className="card overflow-x-auto p-3">
            <h3 className="mb-2 px-2 font-semibold">Piloti</h3>
            <table className="w-full text-[0.95em] tabular-nums">
              <thead className="text-left text-[0.8em] text-muted">
                <tr><th className="w-8 px-2 py-1">#</th><th className="px-2">Pilota</th><th className="px-2">Scuderia</th><th className="px-2 text-right">Vitt.</th><th className="px-2 text-right">Punti</th></tr>
              </thead>
              <tbody>
                {f1.drivers.map((d) => (
                  <tr key={d.name} className="border-t border-line">
                    <td className="px-2 py-1.5 text-muted">{d.pos}</td>
                    <td className="px-2 font-medium">{d.name}</td>
                    <td className="px-2 text-muted">{d.team}</td>
                    <td className="px-2 text-right">{d.wins}</td>
                    <td className="px-2 text-right font-bold">{d.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="card overflow-x-auto p-3">
            <h3 className="mb-2 px-2 font-semibold">Costruttori</h3>
            <table className="w-full text-[0.95em] tabular-nums">
              <thead className="text-left text-[0.8em] text-muted">
                <tr><th className="w-8 px-2 py-1">#</th><th className="px-2">Scuderia</th><th className="px-2 text-right">Vitt.</th><th className="px-2 text-right">Punti</th></tr>
              </thead>
              <tbody>
                {f1.teams.map((d) => (
                  <tr key={d.name} className="border-t border-line">
                    <td className="px-2 py-1.5 text-muted">{d.pos}</td>
                    <td className="px-2 font-medium">{d.name}</td>
                    <td className="px-2 text-right">{d.wins}</td>
                    <td className="px-2 text-right font-bold">{d.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
}

const ZONE_PALETTE = ["#2563eb", "#ea580c", "#16a34a", "#7c3aed", "#0891b2", "#ca8a04"];
const BAD = /retroc|releg|abstieg|descens/i;
/** Un colore diverso per ogni zona, nell'ordine in cui compaiono; le retrocessioni restano rosse. */
export function zoneColors(rows: { zone?: { label: string; color: string } }[]) {
  const out = new Map<string, string>();
  let i = 0,
    bad = 0;
  for (const r of rows) {
    const l = r.zone?.label;
    if (!l || out.has(l)) continue;
    if (BAD.test(l)) out.set(l, bad++ ? "#f87171" : "#dc2626");
    else out.set(l, ZONE_PALETTE[i++ % ZONE_PALETTE.length]);
  }
  // le retrocessioni secondarie (spareggio) sono sopra quella vera: la più bassa resta rosso pieno
  const bads = [...out.keys()].filter((l) => BAD.test(l));
  if (bads.length > 1) bads.forEach((l, j) => out.set(l, j === bads.length - 1 ? "#dc2626" : "#f87171"));
  return out;
}

export function Table({ t, fav, multi }: { t: StandingTable | TableX; fav: Set<string>; multi: boolean }) {
  const us = t.rows.some((r) => r.pct !== undefined); // basket e NFL: vittorie, sconfitte e percentuale
  const zc = zoneColors(t.rows);
  const zones = [...zc.entries()];
  const th = "px-1.5 text-right font-medium";
  return (
    <section className="card overflow-x-auto p-3">
      {multi && <h3 className="mb-2 px-2 font-semibold">{t.name}</h3>}
      <table className="w-full text-[0.95em] tabular-nums">
        <thead className="text-left text-[0.8em] text-muted">
          <tr>
            <th className="w-9 px-2 py-1 font-medium">#</th>
            <th className="px-1.5 font-medium">Squadra</th>
            <th className={th} title="Giocate">G</th>
            <th className={th} title="Vinte">V</th>
            {!us && <th className={th} title="Pareggiate">N</th>}
            <th className={th} title="Perse">P</th>
            {us ? (
              <th className={th} title="Percentuale di vittorie">%</th>
            ) : (
              <>
                <th className={`${th} max-sm:hidden`} title="Gol fatti">GF</th>
                <th className={`${th} max-sm:hidden`} title="Gol subiti">GS</th>
                <th className={th} title="Differenza reti">DR</th>
                <th className={`${th} pr-2`} title="Punti">Pt</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r) => (
            <tr key={r.team.id} className={`border-t border-line ${fav.has(r.team.id) ? "bg-primary/10 font-semibold" : ""}`} style={r.zone ? { boxShadow: `inset 4px 0 0 ${zc.get(r.zone.label)}` } : undefined}>
              <td className="px-2 py-1.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[0.85em] font-semibold" style={r.zone ? { background: zc.get(r.zone.label), color: "#fff" } : undefined} title={r.zone?.label}>
                  {r.rank}
                </span>
              </td>
              <td className="px-1.5">
                <span className="flex items-center gap-2">
                  <Crest src={r.team.logo} name={r.team.name} size={20} />
                  {linkable(r.team.id) ? (
                    <Link href={teamHref(r.team.id)} className="truncate hover:underline">{r.team.name}</Link>
                  ) : (
                    <span className="truncate">{r.team.name}</span>
                  )}
                </span>
              </td>
              <td className="px-1.5 text-right">{r.played}</td>
              <td className="px-1.5 text-right">{r.win}</td>
              {!us && <td className="px-1.5 text-right">{r.draw}</td>}
              <td className="px-1.5 text-right">{r.loss}</td>
              {us ? (
                <td className="px-1.5 text-right font-bold">{r.pct}</td>
              ) : (
                <>
                  <td className="px-1.5 text-right max-sm:hidden">{r.gf}</td>
                  <td className="px-1.5 text-right max-sm:hidden">{r.ga}</td>
                  <td className="px-1.5 text-right">{r.diff > 0 ? `+${r.diff}` : r.diff}</td>
                  <td className="px-1.5 pr-2 text-right font-bold">{r.points}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {zones.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-2 text-[0.82em] text-muted">
          {zones.map(([label, color]) => (
            <li key={label} className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm" style={{ background: color }} /> {label}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
