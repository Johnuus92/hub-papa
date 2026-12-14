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

      {league !== "f1" && tables && <Tables tables={tables} fav={fav} league={league} />}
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

type View = "conference" | "division" | "playoff";

/**
 * Più tabelle. Per NFL, NBA e simili: «Classifica» (per conference), «Division» e «Playoff»;
 * si guarda un gruppo alla volta (a tutta larghezza), partendo da quello della squadra preferita.
 */
export function Tables({ tables, fav, league }: { tables: (StandingTable | TableX)[]; fav: Set<string>; league?: string }) {
  const [view, setView] = useState<View>("conference");
  const [pick, setPick] = useState<Record<string, string>>({});
  const kinds = new Set(tables.map((t) => t.kind).filter(Boolean));
  const grouped = kinds.size > 1;
  const playoffs = grouped && !!league && PLAYOFF_LEAGUES.has(league.replace(/^e:/, ""));
  if (!grouped)
    return (
      <div className={`grid gap-4 ${tables.length > 1 ? "xl:grid-cols-2" : "max-w-5xl"}`}>
        {tables.map((t) => <Table key={t.name} t={t} fav={fav} multi={tables.length > 1} />)}
      </div>
    );
  const conf = tables.filter((t) => t.kind === "conference");
  const list = view === "division" ? tables.filter((t) => t.kind === "division") : conf;
  const favName = list.find((t) => t.rows.some((r) => fav.has(r.team.id)))?.name;
  const chosen = list.find((t) => t.name === pick[view]) ?? list.find((t) => t.name === favName) ?? list[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {([["conference", "Classifica"], ["division", "Division"], ...(playoffs ? [["playoff", "Playoff"]] : [])] as [View, string][]).map(([v, label]) => (
          <button key={v} className={`chip ${view === v ? "chip-active" : ""}`} onClick={() => setView(v)} aria-pressed={view === v}>{label}</button>
        ))}
      </div>
      {view === "playoff" ? (
        <Playoffs league={league!.replace(/^e:/, "")} conf={conf} fav={fav} />
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={view === "division" ? "Division" : "Conference"}>
            {list.map((t) => (
              <button key={t.name} role="tab" aria-selected={t === chosen} className={`rounded-full px-3 py-1 text-[0.88em] font-medium ${t === chosen ? "bg-foreground text-background" : "bg-hover hover:bg-line"}`} onClick={() => setPick({ ...pick, [view]: t.name })}>
                {t.name.replace(/^(National|American) Football Conference$/, (x) => (x.startsWith("Nat") ? "NFC" : "AFC")).replace(/ Conference$/, "")}
                {t.rows.some((r) => fav.has(r.team.id)) && " ★"}
              </button>
            ))}
          </div>
          {chosen && <Table t={chosen} fav={fav} multi />}
          {view === "conference" && (
            <p className="text-[0.85em] text-muted">
              {league?.replace(/^e:/, "") === "nfl"
                ? "In ogni conference vanno ai playoff le prime 7: le 4 vincenti di division (teste di serie 1-4) e 3 wild card (5-7). La n° 1 salta il primo turno."
                : "Le prime 6 vanno direttamente ai playoff, dalla 7 alla 10 si giocano il play-in."}{" "}
              Le lettere accanto al nome dicono cosa è già deciso: z = n° 1, y = division vinta, x = playoff conquistati, e = eliminata.
            </p>
          )}
        </>
      )}
    </div>
  );
}

const PLAYOFF_LEAGUES = new Set(["nfl", "nba"]);

interface PSide { name: string; logo?: string; id?: string; seed?: number }
interface PSeries { a: PSide; b: PSide; winsA: number; winsB: number; games: { id: string; date: string; state: string; status: string; home: { name: string; score?: string }; away: { name: string; score?: string } }[] }
interface PRound { name: string; series: PSeries[] }

/** Tabellone provvisorio («se i playoff iniziassero oggi») dalle teste di serie. */
function provisional(league: string, conf: (StandingTable | TableX)[]): { conf: string; rounds: { name: string; pairs: [PSide | string, PSide | string][] }[] }[] {
  return conf.map((t) => {
    const by = (n: number): PSide | string => {
      const r = t.rows.find((x) => (x.seed ?? x.rank) === n);
      return r ? { name: r.team.name, logo: r.team.logo, id: r.team.id, seed: n } : `${n}ª`;
    };
    const short = t.name.replace(/^(National|American) Football Conference$/, (x) => (x.startsWith("Nat") ? "NFC" : "AFC")).replace(/ Conference$/, "");
    if (league === "nfl")
      return {
        conf: short,
        rounds: [
          { name: "Wild card", pairs: [[by(1), "turno di riposo"], [by(2), by(7)], [by(3), by(6)], [by(4), by(5)]] },
          { name: "Divisional round", pairs: [[`${short} n° 1`, "peggior seed rimasto"], ["vincente", "vincente"]] },
          { name: "Finale di conference", pairs: [["vincente", "vincente"]] },
        ],
      };
    return {
      conf: short,
      rounds: [
        { name: "Play-in", pairs: [[by(7), by(8)], [by(9), by(10)]] },
        { name: "Primo turno", pairs: [[by(1), "8ª (dal play-in)"], [by(2), "7ª (dal play-in)"], [by(3), by(6)], [by(4), by(5)]] },
        { name: "Semifinali", pairs: [["vincente 1-8", "vincente 4-5"], ["vincente 2-7", "vincente 3-6"]] },
        { name: "Finale di conference", pairs: [["vincente", "vincente"]] },
      ],
    };
  });
}

function Playoffs({ league, conf, fav }: { league: string; conf: (StandingTable | TableX)[]; fav: Set<string> }) {
  const [real, setReal] = useState<PRound[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let dead = false;
    json<{ rounds: PRound[] }>(`/api/sport?op=playoffs&league=${encodeURIComponent(league)}`)
      .then((d) => !dead && setReal(d.rounds))
      .catch(() => !dead && setErr(true));
    return () => {
      dead = true;
    };
  }, [league]);
  const isFav = (id?: string) => !!id && [...fav].some((f) => f === id || f.endsWith(`:${id}`));
  const sideEl = (x: PSide | string, win?: boolean) =>
    typeof x === "string" ? (
      <span className="flex items-center gap-2 py-1 text-muted italic">{x}</span>
    ) : (
      <span className={`flex items-center gap-2 py-1 ${isFav(x.id) ? "font-bold text-primary" : ""} ${win ? "font-bold" : ""}`}>
        {x.seed && <span className="w-5 text-right text-[0.8em] tabular-nums text-muted">{x.seed}</span>}
        <Crest src={x.logo} name={x.name} size={20} />
        <span className="truncate">{x.name}</span>
      </span>
    );
  if (!real && !err) return <p className="card text-muted">Carico i playoff…</p>;
  if (real && real.length)
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[0.85em] font-semibold text-green-600">Tabellone reale dei playoff (ESPN).</p>
        <div className="flex gap-4 overflow-x-auto pb-2">
          {real.map((r) => (
            <section key={r.name} className="card flex w-72 shrink-0 flex-col gap-2 p-3">
              <h3 className="font-semibold">{r.name}</h3>
              {r.series.map((s, i) => {
                const last = s.games[s.games.length - 1];
                const single = s.games.length === 1 && league === "nfl";
                const sc = (n: string) => (last?.home.name === n ? last.home.score : last?.away.score);
                return (
                  <div key={i} className="rounded-xl bg-hover/60 px-3 py-1.5">
                    {[["a", s.a, s.winsA] as const, ["b", s.b, s.winsB] as const].map(([k, t, w]) => (
                      <div key={k} className="flex items-center justify-between gap-2">
                        {sideEl(t, (k === "a" ? s.winsA > s.winsB : s.winsB > s.winsA) && last?.state === "post")}
                        <span className="font-bold tabular-nums">{single ? (sc(t.name) ?? "") : w}</span>
                      </div>
                    ))}
                    {last && last.state !== "post" && <p className="text-[0.78em] text-muted">{last.state === "in" ? "In corso" : new Date(last.date).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>}
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </div>
    );
  const prov = provisional(league, conf);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[0.85em] text-muted">
        <b>Provvisorio:</b> gli accoppiamenti se i playoff iniziassero oggi, dalle teste di serie attuali. Quando cominciano i playoff veri qui compare il tabellone reale.
      </p>
      {prov.map((c) => (
        <section key={c.conf} className="card p-3">
          <h3 className="mb-2 font-semibold">{c.conf}</h3>
          <div className="flex gap-4 overflow-x-auto pb-1">
            {c.rounds.map((r) => (
              <div key={r.name} className="flex w-64 shrink-0 flex-col gap-2">
                <h4 className="text-[0.8em] font-semibold uppercase tracking-wide text-muted">{r.name}</h4>
                {r.pairs.map(([a, b], i) => (
                  <div key={i} className="rounded-xl bg-hover/60 px-3 py-1.5">
                    {sideEl(a)}
                    <div className="border-t border-line/70" />
                    {sideEl(b)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const CLINCH: Record<string, string> = {
  z: "Testa di serie n° 1 conquistata",
  y: "Division vinta",
  x: "Playoff conquistati",
  w: "Wild card conquistata",
  "*": "Testa di serie n° 1 e fattore campo",
  pi: "Play-in conquistato",
  e: "Eliminata dai playoff",
};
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
  const extraCols = t.rows.find((r) => r.extra?.length)?.extra?.map((x) => ({ key: x.key, label: x.label, title: x.title })) ?? [];
  const hasTies = us && t.rows.some((r) => r.draw > 0);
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
            {(!us || hasTies) && <th className={th} title="Pareggiate">N</th>}
            <th className={th} title="Perse">P</th>
            {us ? (
              <>
                <th className={th} title="Percentuale di vittorie">%</th>
                {extraCols.map((c) => <th key={c.key} className={`${th} max-md:hidden ${c.key === "streak" ? "pr-2" : ""}`} title={c.title}>{c.label}</th>)}
              </>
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
                  {r.clinch && <span className={`text-[0.75em] font-bold ${r.clinch === "e" ? "text-critical" : "text-green-600"}`} title={CLINCH[r.clinch] ?? r.clinch}>{r.clinch}</span>}
                </span>
              </td>
              <td className="px-1.5 text-right">{r.played}</td>
              <td className="px-1.5 text-right">{r.win}</td>
              {(!us || hasTies) && <td className="px-1.5 text-right">{r.draw}</td>}
              <td className="px-1.5 text-right">{r.loss}</td>
              {us ? (
                <>
                  <td className="px-1.5 text-right font-bold">{r.pct}</td>
                  {extraCols.map((c) => {
                    const val = r.extra?.find((x) => x.key === c.key)?.value ?? "";
                    const color = c.key === "streak" ? (val.startsWith("V") ? "text-green-600" : val.startsWith("P") ? "text-critical" : "") : c.key === "diff" ? (val.startsWith("-") ? "text-critical" : val && val !== "0" ? "text-green-600" : "") : "";
                    return <td key={c.key} className={`whitespace-nowrap px-1.5 text-right max-md:hidden ${color} ${c.key === "streak" ? "pr-2 font-semibold" : ""}`}>{c.key === "diff" && val && !val.startsWith("-") && val !== "0" ? `+${val.replace(/^\+/, "")}` : val}</td>;
                  })}
                </>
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
