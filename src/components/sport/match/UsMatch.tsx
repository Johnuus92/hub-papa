"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { BoxGroup, MatchDetail, UsDetail, UsShot } from "@/lib/sport";
import { linkable, playerHref } from "@/lib/sportdata/links";
import { Crest } from "../MatchRow";
import { sideColors } from "./Momentum";
import Replay3D, { sceneFor } from "./Replay3D";

type Side = "home" | "away";

/** Id del giocatore con la fonte davanti, per aprirne la pagina. */
function pid(m: MatchDetail, id: string) {
  if (m.source === "sofascore" || m.id.startsWith("s:")) return `s:${id}`;
  const league = m.compId?.replace(/^e:/, "") ?? m.league;
  return `e:${league}:${id}`;
}

function TeamChips({ m, side, set }: { m: MatchDetail; side: Side; set: (s: Side) => void }) {
  return (
    <div className="flex gap-2">
      {(["home", "away"] as const).map((s) => (
        <button key={s} className={`chip flex items-center gap-2 ${side === s ? "chip-active" : ""}`} onClick={() => set(s)}>
          <Crest src={m[s].logo} name={m[s].name} size={18} />
          {m[s].name}
        </button>
      ))}
    </div>
  );
}

/* ---------- parziali ---------- */

export function Linescore({ m, us }: { m: MatchDetail; us: UsDetail }) {
  const { labels, home, away } = us.periods;
  if (!labels.length) return null;
  const cols = sideColors(m);
  return (
    <section className="card overflow-x-auto">
      <h2 className="mb-3 font-semibold">Parziali per {us.periodName.toLowerCase()}</h2>
      <table className="w-full text-[0.95em] tabular-nums">
        <thead className="text-[0.8em] text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-medium">Squadra</th>
            {labels.map((l, i) => (
              <th key={i} className="w-12 px-2 text-center font-medium">{l}</th>
            ))}
            <th className="w-14 px-2 text-center font-semibold">Tot.</th>
          </tr>
        </thead>
        <tbody>
          {(["home", "away"] as const).map((s) => {
            const row = s === "home" ? home : away;
            const other = s === "home" ? away : home;
            return (
              <tr key={s} className="border-t border-line">
                <td className="px-2 py-2">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="h-4 w-1 rounded-full" style={{ background: cols[s] }} />
                    <Crest src={m[s].logo} name={m[s].name} size={20} />
                    <span className="truncate">{m[s].name}</span>
                  </span>
                </td>
                {labels.map((_, i) => (
                  <td key={i} className={`px-2 text-center ${Number(row[i]) > Number(other[i]) ? "font-bold" : "text-muted"}`}>{row[i] ?? ""}</td>
                ))}
                <td className="px-2 text-center text-[1.1em] font-black">{m[s].score ?? "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/* ---------- probabilità di vittoria ---------- */

export function WinProb({ m, us }: { m: MatchDetail; us: UsDetail }) {
  const [hover, setHover] = useState<number | null>(null);
  const pts = us.winProb;
  if (pts.length < 3) return null;
  const cols = sideColors(m);
  const W = 600,
    H = 170;
  const x = (i: number) => (i / (pts.length - 1)) * W;
  const y = (p: number) => H - p * H;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.p).toFixed(1)}`).join("");
  const area = `${line}L${W},${H / 2}L0,${H / 2}Z`;
  const breaks = pts.map((p, i) => (i && p.period !== pts[i - 1].period ? i : -1)).filter((i) => i > 0);
  const last = pts[pts.length - 1].p;
  const h = hover !== null ? pts[hover] : null;
  return (
    <section className="card">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Probabilità di vittoria</h2>
        <span className="flex gap-4 text-[0.85em] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: cols.home }} />{m.home.name} {Math.round(last * 100)}%</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: cols.away }} />{m.away.name} {Math.round((1 - last) * 100)}%</span>
        </span>
      </div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-44 w-full"
          preserveAspectRatio="none"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setHover(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1)))));
          }}
          onMouseLeave={() => setHover(null)}
          role="img"
          aria-label={`Probabilità di vittoria finale: ${m.home.name} ${Math.round(last * 100)}%`}
        >
          <defs>
            <clipPath id="wp-top"><rect x="0" y="0" width={W} height={H / 2} /></clipPath>
            <clipPath id="wp-bot"><rect x="0" y={H / 2} width={W} height={H / 2} /></clipPath>
          </defs>
          <path d={area} fill={cols.home} opacity=".22" clipPath="url(#wp-top)" />
          <path d={area} fill={cols.away} opacity=".22" clipPath="url(#wp-bot)" />
          <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="currentColor" strokeOpacity=".25" strokeDasharray="4 4" />
          {breaks.map((i) => <line key={i} x1={x(i)} x2={x(i)} y1="0" y2={H} stroke="currentColor" strokeOpacity=".12" />)}
          <path d={line} fill="none" stroke={cols.home} strokeWidth="2" vectorEffect="non-scaling-stroke" clipPath="url(#wp-top)" />
          <path d={line} fill="none" stroke={cols.away} strokeWidth="2" vectorEffect="non-scaling-stroke" clipPath="url(#wp-bot)" />
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="currentColor" strokeOpacity=".4" vectorEffect="non-scaling-stroke" />}
        </svg>
        {h && hover !== null && (
          <div className="pointer-events-none absolute top-1 rounded-lg bg-black/80 px-2.5 py-1.5 text-[0.8em] text-white" style={{ left: `min(calc(${(hover / (pts.length - 1)) * 100}% + 8px), calc(100% - 11rem))` }}>
            {us.periodName} {h.period}: {m.home.name} {Math.round(h.p * 100)}% · {m.away.name} {Math.round((1 - h.p) * 100)}%
          </div>
        )}
        <div className="mt-1 flex justify-between text-[0.75em] text-muted">
          <span>Inizio</span>
          <span>Fine</span>
        </div>
      </div>
      <p className="mt-1 text-[0.8em] text-muted">Modello di ESPN, aggiornato azione per azione.</p>
    </section>
  );
}

/* ---------- migliori ---------- */

export function Leaders({ m, us }: { m: MatchDetail; us: UsDetail }) {
  const h = us.leaders.find((l) => l.side === "home")?.items ?? [];
  const a = us.leaders.find((l) => l.side === "away")?.items ?? [];
  const labels = [...new Set([...h, ...a].map((x) => x.label))];
  if (!labels.length) return null;
  const Cell = ({ x, right }: { x?: (typeof h)[number]; right?: boolean }) =>
    x ? (
      <div className={`flex min-w-0 items-center gap-2 ${right ? "flex-row-reverse text-right" : ""}`}>
        {x.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto ESPN
          <img src={x.photo} alt="" className="h-10 w-10 shrink-0 rounded-full bg-hover object-cover" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
        ) : (
          <span className="h-10 w-10 shrink-0 rounded-full bg-hover" />
        )}
        <span className="min-w-0">
          {x.id && linkable(pid(m, x.id)) ? (
            <Link href={playerHref(pid(m, x.id))} className="block truncate font-medium hover:underline">{x.name}</Link>
          ) : (
            <span className="block truncate font-medium">{x.name}</span>
          )}
          <span className="block truncate text-[0.85em] text-muted">{x.value}</span>
        </span>
      </div>
    ) : (
      <span />
    );
  return (
    <section className="card">
      <h2 className="mb-3 font-semibold">I migliori</h2>
      <ul className="flex flex-col divide-y divide-line">
        {labels.map((l) => (
          <li key={l} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2">
            <Cell x={h.find((x) => x.label === l)} />
            <span className="rounded-full bg-hover px-2.5 py-0.5 text-[0.78em] font-semibold text-muted">{l}</span>
            <Cell x={a.find((x) => x.label === l)} right />
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- tabellino ---------- */

function GroupTable({ m, g }: { m: MatchDetail; g: BoxGroup }) {
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
  const val = (s: string) => {
    if (/^\d+:\d\d$/.test(s)) return Number(s.split(":")[0]) * 60 + Number(s.split(":")[1]);
    return parseFloat(s.replace(",", ".").replace(/^\+/, "")) || 0;
  };
  const played = g.rows.filter((r) => !r.dnp);
  const rows = sort ? [...played].sort((a, b) => (val(b.stats[sort.col] ?? "") - val(a.stats[sort.col] ?? "")) * sort.dir) : played;
  const starters = !sort && rows.some((r) => r.starter) && rows.some((r) => !r.starter);
  const dnp = g.rows.filter((r) => r.dnp);
  const ordered = starters ? [...rows.filter((r) => r.starter), ...rows.filter((r) => !r.starter)] : rows;
  const firstBench = starters ? ordered.findIndex((r) => !r.starter) : -1;
  return (
    <section className="card overflow-x-auto p-3">
      <h3 className="mb-2 px-2 font-semibold">{g.title}</h3>
      <table className="w-full text-[0.92em] tabular-nums">
        <thead className="text-[0.75em] text-muted">
          <tr>
            <th className="sticky left-0 bg-surface px-2 py-1 text-left font-medium">Giocatore</th>
            {g.labels.map((l, i) => (
              <th key={i} className="px-1.5 text-right font-medium" title={g.descriptions?.[i]}>
                <button className={`hover:text-foreground ${sort?.col === i ? "text-foreground underline" : ""}`} onClick={() => setSort((s) => (s?.col === i ? (s.dir === 1 ? { col: i, dir: -1 } : null) : { col: i, dir: 1 }))}>
                  {l}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ordered.map((r, i) => (
            <tr key={r.id + i} className={`border-t ${i === firstBench ? "border-t-2 border-line" : "border-line/60"}`}>
              <td className="sticky left-0 bg-surface px-2 py-1.5">
                <span className="flex min-w-[10rem] items-center gap-2">
                  {r.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- foto del giocatore
                    <img src={r.photo} alt="" className="h-7 w-7 shrink-0 rounded-full bg-hover object-cover" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                  ) : (
                    <span className="h-7 w-7 shrink-0 rounded-full bg-hover" />
                  )}
                  {linkable(pid(m, r.id)) ? (
                    <Link href={playerHref(pid(m, r.id))} className="truncate font-medium hover:underline">{r.short}</Link>
                  ) : (
                    <span className="truncate font-medium">{r.short}</span>
                  )}
                  {r.pos && <span className="text-[0.8em] text-muted">{r.pos}</span>}
                </span>
              </td>
              {g.labels.map((_, k) => (
                <td key={k} className="px-1.5 text-right">{r.stats[k] ?? ""}</td>
              ))}
            </tr>
          ))}
          {g.totals && (
            <tr className="border-t-2 border-line font-bold">
              <td className="sticky left-0 bg-surface px-2 py-1.5">Totale</td>
              {g.labels.map((_, k) => <td key={k} className="px-1.5 text-right">{g.totals?.[k] ?? ""}</td>)}
            </tr>
          )}
        </tbody>
      </table>
      {starters && <p className="mt-2 px-2 text-[0.78em] text-muted">Sopra la linea i titolari, sotto chi è entrato dalla panchina. Tocca un&apos;intestazione per ordinare.</p>}
      {dnp.length > 0 && <p className="mt-1 px-2 text-[0.8em] text-muted">Non hanno giocato: {dnp.map((r) => `${r.short} (${r.dnp})`).join(", ")}.</p>}
    </section>
  );
}

export function BoxScore({ m, us }: { m: MatchDetail; us: UsDetail }) {
  const [side, setSide] = useState<Side>("home");
  const box = us.box.find((b) => b.side === side);
  return (
    <div className="flex flex-col gap-4">
      <TeamChips m={m} side={side} set={setSide} />
      {!box ? <p className="card text-muted">Tabellino non disponibile per questa squadra.</p> : box.groups.map((g) => <GroupTable key={g.key + side} m={m} g={g} />)}
    </div>
  );
}

/* ---------- azioni e drive ---------- */

export function Plays({ m, us }: { m: MatchDetail; us: UsDetail }) {
  const periods = [...new Set(us.plays.map((p) => p.period))].sort((a, b) => a - b);
  const [period, setPeriod] = useState<number | 0>(0);
  const [onlyScore, setOnlyScore] = useState(us.plays.length > 120);
  const cols = sideColors(m);
  const list = us.plays.filter((p) => (!period || p.period === period) && (!onlyScore || p.scoring)).slice().reverse();
  return (
    <section className="card">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 font-semibold">Azione per azione</h2>
        <button className={`chip ${period === 0 ? "chip-active" : ""}`} onClick={() => setPeriod(0)}>Tutti</button>
        {periods.map((p) => (
          <button key={p} className={`chip ${period === p ? "chip-active" : ""}`} onClick={() => setPeriod(p)}>
            {p > (us.periodName === "Periodo" ? 3 : 4) ? "Suppl." : `${p}° ${us.periodName.toLowerCase()}`}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-[0.9em]">
          <input type="checkbox" checked={onlyScore} onChange={(e) => setOnlyScore(e.target.checked)} /> Solo punti
        </label>
      </div>
      {!list.length && <p className="text-muted">Nessuna azione.</p>}
      <ol className="flex max-h-[38rem] flex-col overflow-y-auto">
        {list.slice(0, 400).map((p, i) => (
          <li key={i} className={`grid grid-cols-[3.5rem_1fr_4.5rem] items-start gap-3 border-t border-line/60 py-2 ${p.scoring ? "" : "text-[0.95em]"}`}>
            <span className="tabular-nums text-muted">
              {p.clock}
              <span className="block text-[0.75em]">{p.period}° {us.periodName === "Quarto" ? "q" : "p"}</span>
            </span>
            <span className="flex min-w-0 gap-2">
              <span className="mt-1 h-4 w-1 shrink-0 rounded-full" style={{ background: p.side ? cols[p.side] : "transparent" }} />
              <span className={p.scoring ? "font-semibold" : ""}>
                {p.kind && <span className="mr-1.5 rounded bg-hover px-1.5 py-0.5 text-[0.75em] font-semibold text-muted">{p.kind}</span>}
                {p.text}
              </span>
            </span>
            <span className={`text-right tabular-nums ${p.scoring ? "font-bold" : "text-muted"}`}>
              {p.home}-{p.away}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[0.78em] text-muted">Testo delle azioni in inglese, come lo dà ESPN.</p>
    </section>
  );
}

export function Drives({ m, us }: { m: MatchDetail; us: UsDetail }) {
  const cols = sideColors(m);
  const drives = (us.drives ?? []).slice().reverse();
  if (!drives.length) return null;
  return (
    <section className="card">
      <h2 className="mb-3 font-semibold">Drive</h2>
      <ol className="flex flex-col">
        {drives.map((d, i) => {
          const a = d.startYard ?? 0,
            b = d.endYard ?? a;
          const team = d.side ? m[d.side] : null;
          return (
            <li key={i} className="grid grid-cols-[2rem_1fr] items-center gap-3 border-t border-line/60 py-2.5 sm:grid-cols-[2rem_minmax(0,16rem)_1fr]">
              {team ? <Crest src={team.logo} name={team.name} size={26} /> : <span />}
              <div className="min-w-0">
                <span className={`mr-2 rounded-md px-2 py-0.5 text-[0.78em] font-bold ${d.score ? "bg-green-600 text-white" : "bg-hover text-muted"}`}>{d.result || "In corso"}</span>
                <span className="text-[0.85em] text-muted">
                  {d.period}° q · {d.plays} azioni · {d.yards} yard{d.time ? ` · ${d.time}` : ""}
                </span>
                <span className="block truncate text-[0.8em] text-muted">Partenza: {d.start || "–"}</span>
              </div>
              {/* campo: la squadra attacca sempre verso destra */}
              <div className="relative col-span-2 h-6 overflow-hidden rounded-md bg-green-700/80 sm:col-span-1" title={`Da ${a} a ${b} yard dalla propria end zone`}>
                {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((t) => <span key={t} className="absolute inset-y-0 w-px bg-white/25" style={{ left: `${t}%` }} />)}
                <span className="absolute inset-y-0 left-0 w-[4%] bg-black/25" />
                <span className="absolute inset-y-0 right-0 w-[4%] bg-black/25" />
                <span className="absolute inset-y-1 rounded" style={{ left: `${Math.min(a, b)}%`, width: `${Math.max(1, Math.abs(b - a))}%`, background: d.side ? cols[d.side] : "#fff", boxShadow: "0 0 0 1.5px rgba(255,255,255,.85)" }} />
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[0.78em] text-muted">La barra mostra dove è partito e dove è finito il drive: ogni squadra attacca verso destra.</p>
    </section>
  );
}

/* ---------- andamento (NFL): spinta drive per drive ---------- */
/**
 * Come il momentum del calcio, ma per drive: sopra la linea spinge la squadra di casa, sotto quella in trasferta.
 * L'altezza cresce con le yard guadagnate e con i punti segnati (touchdown più di un field goal).
 */
export function UsMomentum({ m, us, show3d, set3d }: { m: MatchDetail; us: UsDetail; show3d: boolean; set3d: (v: boolean) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const drives = (us.drives ?? []).filter((d) => d.side);
  const c = sideColors(m);
  const btn3d = (
    <button className={`rounded-full border px-2 text-[0.75em] font-bold ${show3d ? "border-transparent text-white" : "border-line"}`} style={show3d ? { background: "var(--c1)" } : undefined} onClick={() => set3d(!show3d)} aria-pressed={show3d}>
      3D
    </button>
  );
  if (drives.length < 4) {
    // basket, hockey…: niente drive, l'andamento si vede nel replay 3D costruito dalla cronaca
    if (!sceneFor(m, us)) return null;
    return (
      <section className="card">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold uppercase tracking-wide">Replay 3D {btn3d}</h2>
        </div>
        {show3d ? <Replay3D m={m} us={us} colors={c} /> : <p className="text-[0.9em] text-muted">Il campo in 3D con la spinta delle due squadre e la traiettoria di ogni punto segnato. Premi «3D» per vederlo.</p>}
      </section>
    );
  }
  const pts = (d: (typeof drives)[number]) => (!d.score ? 0 : /touchdown|td/i.test(d.result) ? 7 : /field goal|fg|calcio/i.test(d.result) ? 3 : 2);
  const val = drives.map((d) => (d.side === "home" ? 1 : -1) * Math.min(1, Math.max(0.06, d.yards / 75) * 0.7 + pts(d) / 7 * 0.45));
  // larghezza fissa del grafico (come quello del calcio), qualunque sia il numero di drive
  const len = drives.length, W = 910 / len, H = 56;
  const sm = val.map((_, i) => (val[i - 1] ?? val[i]) * 0.2 + val[i] * 0.6 + (val[i + 1] ?? val[i]) * 0.2);
  const xy = sm.map((v, i) => [i * W + W / 2, H - v * (H - 4)] as const);
  let d = `M 0 ${H} L ${xy[0][0]} ${xy[0][1]}`;
  for (let i = 1; i < xy.length; i++) {
    const [px, py] = xy[i - 1];
    const [x, y] = xy[i];
    const mx = (px + x) / 2;
    d += ` C ${mx} ${py}, ${mx} ${y}, ${x} ${y}`;
  }
  d += ` L ${len * W} ${H} Z`;
  const quarters = drives.map((dr, i) => (i && dr.period !== drives[i - 1].period ? i : -1)).filter((i) => i > 0);
  const h = hover !== null ? drives[hover] : null;
  return (
    <section className="card">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold uppercase tracking-wide">Andamento {btn3d}</h2>
        <span className="flex gap-4 text-[0.85em] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.home }} />{m.home.name}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.away }} />{m.away.name}</span>
        </span>
      </div>
      {show3d ? <Replay3D m={m} us={us} colors={c} /> : <div className="relative">
        <svg viewBox={`0 -16 ${len * W} ${2 * H + 50}`} className="w-full" role="img" aria-label="Andamento della partita drive per drive" onMouseLeave={() => setHover(null)}>
          <defs>
            <clipPath id="um-top"><rect x="0" y="-16" width={len * W} height={H + 16} /></clipPath>
            <clipPath id="um-bot"><rect x="0" y={H} width={len * W} height={H + 20} /></clipPath>
          </defs>
          <rect x="0" y="0" width={len * W} height={H} fill={c.home} opacity=".07" />
          <rect x="0" y={H} width={len * W} height={H} fill={c.away} opacity=".07" />
          <path d={d} fill={c.home} clipPath="url(#um-top)" opacity=".85" />
          <path d={d} fill={c.away} clipPath="url(#um-bot)" opacity=".85" />
          <line x1="0" x2={len * W} y1={H} y2={H} className="stroke-line" strokeWidth="1" />
          {quarters.map((i) => <line key={i} x1={i * W} x2={i * W} y1={0} y2={2 * H} className="stroke-muted" strokeWidth="1" strokeDasharray="4 4" opacity=".6" />)}
          {drives.map((dr, i) => (
            <g key={i}>
              <rect x={i * W} y={-16} width={W} height={2 * H + 32} fill="transparent" onMouseEnter={() => setHover(i)} />
              {dr.score && (
                <g transform={`translate(${i * W + W / 2} ${dr.side === "home" ? -8 : 2 * H + 9})`}>
                  <rect x={-11} y={-7} width={22} height={14} rx={4} fill={dr.side === "home" ? c.home : c.away} stroke="#fff" strokeWidth={1} />
                  <text y={3.2} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#fff">{pts(dr) >= 6 ? "TD" : pts(dr) === 3 ? "FG" : "SF"}</text>
                </g>
              )}
            </g>
          ))}
          {hover !== null && <line x1={hover * W + W / 2} x2={hover * W + W / 2} y1={0} y2={2 * H} className="stroke-foreground" strokeWidth="1" opacity=".4" />}
          {[0, ...quarters].map((i, k) => (
            <text key={i} x={i * W + 4} y={2 * H + 32} fontSize="11" className="fill-muted">{k + 1}° quarto</text>
          ))}
        </svg>
        {h && hover !== null && (
          <div className="pointer-events-none absolute top-0 rounded-lg bg-[var(--chart-tooltip-bg)] px-2 py-1 text-[0.8em] text-[var(--chart-tooltip-text)] ring-1 ring-[var(--border-default)] shadow" style={{ left: `${Math.min(70, (hover / len) * 100)}%` }}>
            {h.period}° q · {m[h.side!].name}: {h.yards} yard, {h.result || "in corso"}
          </div>
        )}
      </div>}
      <p className="mt-1 text-[0.8em] text-muted">Stima dell&apos;hub drive per drive: yard guadagnate e punti segnati. TD = touchdown, FG = field goal, SF = safety.</p>
    </section>
  );
}

/* ---------- mappa dei tiri (basket) ---------- */

function Court({ shots, color }: { shots: UsShot[]; color: string }) {
  return (
    <svg viewBox="-1 -1 52 49" className="w-full rounded-xl" style={{ background: "#e9c79a" }} role="img" aria-label="Mappa dei tiri">
      <g fill="none" stroke="#7a4b1f" strokeWidth=".3">
        <rect x="0" y="0" width="50" height="47" />
        <rect x="17" y="0" width="16" height="19" fill="#d9a86f" />
        <circle cx="25" cy="19" r="6" />
        <line x1="22" y1="4" x2="28" y2="4" strokeWidth=".5" />
        <circle cx="25" cy="5.25" r=".75" stroke="#c2410c" />
        <path d="M3,0 L3,14 A23.75,23.75 0 0 0 47,14 L47,0" />
        <path d="M19,47 A6,6 0 0 1 31,47" />
      </g>
      {shots.map((s, i) =>
        s.made ? (
          <circle key={i} cx={s.x} cy={s.y} r=".85" fill={color} stroke="#fff" strokeWidth=".2">
            <title>{s.text}</title>
          </circle>
        ) : (
          <g key={i} stroke="#6b7280" strokeWidth=".3" opacity=".8">
            <title>{s.text}</title>
            <line x1={s.x - 0.6} y1={s.y - 0.6} x2={s.x + 0.6} y2={s.y + 0.6} />
            <line x1={s.x - 0.6} y1={s.y + 0.6} x2={s.x + 0.6} y2={s.y - 0.6} />
          </g>
        ),
      )}
    </svg>
  );
}

export function ShotChart({ m, us }: { m: MatchDetail; us: UsDetail }) {
  const [period, setPeriod] = useState(0);
  const [player, setPlayer] = useState("");
  const cols = sideColors(m);
  const all = useMemo(() => us.shots ?? [], [us.shots]);
  const periods = [...new Set(all.map((s) => s.period))].sort((a, b) => a - b);
  const players = [...new Set(all.map((s) => s.player).filter((x): x is string => !!x))].sort();
  const shown = all.filter((s) => (!period || s.period === period) && (!player || s.player === player));
  const pct = (a: number, b: number) => (b ? `${a}/${b} (${Math.round((a / b) * 100)}%)` : "–");
  return (
    <section className="card">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 font-semibold">Mappa dei tiri</h2>
        <button className={`chip ${period === 0 ? "chip-active" : ""}`} onClick={() => setPeriod(0)}>Tutta la partita</button>
        {periods.map((p) => (
          <button key={p} className={`chip ${period === p ? "chip-active" : ""}`} onClick={() => setPeriod(p)}>{p > 4 ? "Suppl." : `${p}° quarto`}</button>
        ))}
        <select className="input ml-auto py-1" value={player} onChange={(e) => setPlayer(e.target.value)} aria-label="Giocatore">
          <option value="">Tutti i giocatori</option>
          {players.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {(["home", "away"] as const).map((s) => {
          const list = shown.filter((x) => x.side === s);
          const made = list.filter((x) => x.made).length;
          const t3 = list.filter((x) => x.three);
          const near = list.filter((x) => Math.hypot(x.x - 25, x.y - 5.25) < 8);
          return (
            <div key={s} className="flex flex-col gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <Crest src={m[s].logo} name={m[s].name} size={22} /> {m[s].name}
              </span>
              <Court shots={list} color={cols[s]} />
              <dl className="grid grid-cols-3 gap-2 text-center text-[0.85em]">
                <div className="rounded-lg bg-hover p-2"><dt className="text-muted">Dal campo</dt><dd className="font-bold tabular-nums">{pct(made, list.length)}</dd></div>
                <div className="rounded-lg bg-hover p-2"><dt className="text-muted">Da 3</dt><dd className="font-bold tabular-nums">{pct(t3.filter((x) => x.made).length, t3.length)}</dd></div>
                <div className="rounded-lg bg-hover p-2"><dt className="text-muted">Vicino al canestro</dt><dd className="font-bold tabular-nums">{pct(near.filter((x) => x.made).length, near.length)}</dd></div>
              </dl>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[0.8em] text-muted">Pallino pieno: canestro. Croce: errore. Tiri liberi esclusi. Coordinate di ESPN.</p>
    </section>
  );
}

/* ---------- riepilogo ---------- */

export function UsSummary({ m, us, onTab, show3d, set3d }: { m: MatchDetail; us: UsDetail; onTab: (t: "statistiche" | "azioni" | "tabellino") => void; show3d: boolean; set3d: (v: boolean) => void }) {
  const scoring = us.periodName === "Quarto" && m.sport === "basket" ? [] : us.plays.filter((p) => p.scoring);
  const scoringBlock = scoring.length > 0 && (
        <section className="card">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold">Punti segnati</h2>
            <button className="chip" onClick={() => onTab("azioni")}>Tutte le azioni</button>
          </div>
          <ol className="flex flex-col">
            {scoring.map((p, i) => (
              <li key={i} className="grid grid-cols-[2rem_1fr_4.5rem] items-center gap-3 border-t border-line/60 py-2">
                {p.side ? <Crest src={m[p.side].logo} name={m[p.side].name} size={24} /> : <span />}
                <span className="min-w-0">
                  <span className="text-[0.8em] text-muted">{p.period}° {us.periodName.toLowerCase()} · {p.clock}{p.kind ? ` · ${p.kind}` : ""}</span>
                  <span className="block">{p.text}</span>
                </span>
                <span className="text-right font-bold tabular-nums">{p.home}-{p.away}</span>
              </li>
            ))}
          </ol>
        </section>
      );
  return (
    <div className="flex flex-col gap-4">
      <UsMomentum m={m} us={us} show3d={show3d} set3d={set3d} />
      <Linescore m={m} us={us} />
      <WinProb m={m} us={us} />
      {scoringBlock}
      <div className="grid gap-4 xl:grid-cols-2">
        <Leaders m={m} us={us} />
        <section className="card">
          <h2 className="mb-3 font-semibold">In breve</h2>
          {!m.stats.length ? (
            <p className="text-muted">{m.state === "pre" ? "Le statistiche arrivano a partita iniziata." : "Statistiche non disponibili."}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {m.stats.slice(0, 10).map((s) => (
                <li key={s.label} className="grid grid-cols-[5rem_1fr_5rem] items-center text-[0.95em] tabular-nums">
                  <span className={s.hv > s.av ? "font-bold" : ""}>{s.home}</span>
                  <span className="text-center text-muted">{s.label}</span>
                  <span className={`text-right ${s.av > s.hv ? "font-bold" : ""}`}>{s.away}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {m.stats.length > 0 && <button className="chip" onClick={() => onTab("statistiche")}>Tutte le statistiche</button>}
            {us.box.length > 0 && <button className="chip" onClick={() => onTab("tabellino")}>Tabellino</button>}
          </div>
        </section>
      </div>
      {(us.injuries?.length || us.odds || us.series) && (
        <section className="card">
          <h2 className="mb-3 font-semibold">Da sapere</h2>
          {us.series && <p className="mb-1">Serie stagionale: {us.series}</p>}
          {us.odds && <p className="mb-3 text-muted">{us.odds}</p>}
          {!!us.injuries?.length && (
            <div className="grid gap-4 md:grid-cols-2">
              {(["home", "away"] as const).map((s) => {
                const list = us.injuries!.filter((i) => i.side === s);
                return (
                  <div key={s}>
                    <h3 className="mb-1 font-medium">Infortunati {m[s].name}</h3>
                    {!list.length ? (
                      <p className="text-[0.9em] text-muted">Nessuno.</p>
                    ) : (
                      <ul className="text-[0.9em]">
                        {list.map((i) => (
                          <li key={i.name} className="flex justify-between gap-2 border-t border-line/60 py-1">
                            <span>{i.name}{i.detail ? <span className="text-muted"> · {i.detail}</span> : null}</span>
                            <span className={i.status === "Fuori" ? "font-semibold text-critical" : "text-muted"}>{i.status}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
