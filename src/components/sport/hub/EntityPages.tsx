"use client";

import { themeOf } from "../theme";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { compPage, playerPage, teamPage } from "@/lib/sportdata";
import { sofaCompMedia, sofaCompStats } from "@/lib/sportdata/sofa";
import { Highlights } from "../MatchPage";
import type { CompPage, Ev, Highlight, PlayerPage, PlayerStatRow, TeamPage } from "@/lib/sportdata/model";
import { compHref, linkable, matchHref, playerHref, stadiumHref, teamHref } from "@/lib/sportdata/links";
import { sofaTeamMissing } from "@/lib/sofascore";
import type { MissingPlayer } from "@/lib/sport";
import { MissingList } from "../match/Missing";
import { useHub } from "@/lib/store";
import { Crest } from "../MatchRow";
import { Table } from "../StandingsTab";
import { EvRow } from "./EvList";
import { FavStar, NotifyBell } from "./Marks";

function Back() {
  return (
    <Link href="/sport" className="btn self-start">
      <ArrowLeft size={16} /> Sport
    </Link>
  );
}
function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let dead = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nuova richiesta
    setData(null);
    setErr("");
    fn()
      .then((d) => !dead && setData(d))
      .catch((e: Error) => !dead && setErr(e.message));
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dipendenze passate da chi chiama
  }, deps);
  return { data, err };
}
const Src = ({ s }: { s: "s" | "e" }) => <p className="text-[0.8em] text-muted">{s === "s" ? "Dati da Sofascore (fonte non ufficiale)." : "Sofascore non risponde: dati da ESPN, più limitati."}</p>;

function EvCard({ title, list, fav }: { title: string; list: Ev[]; fav: Set<string> }) {
  const router = useRouter();
  if (!list.length) return null;
  return (
    <section className="card p-0">
      <h2 className="px-4 pb-1 pt-4 font-semibold">{title}</h2>
      <div className="flex flex-col divide-y divide-line pb-2">
        {list.map((e) => (
          <div key={e.id}>
            <p className="px-4 pt-2 text-[0.75em] text-muted">{e.comp.name}{e.round ? ` · ${e.round}` : ""}</p>
            <ul>
              <EvRow e={e} fav={fav} showDate onOpen={(x) => router.push(matchHref(x.id))} />
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Tabs<T extends string>({ tabs, tab, set }: { tabs: { id: T; label: string }[]; tab: T; set: (t: T) => void }) {
  return (
    <nav className="flex flex-wrap gap-1.5">
      {tabs.map((t) => (
        <button key={t.id} className={`chip px-4 py-1.5 ${tab === t.id ? "chip-active" : ""}`} aria-pressed={tab === t.id} onClick={() => set(t.id)}>
          {t.label}
        </button>
      ))}
    </nav>
  );
}

/* ---------- squadra ---------- */

/** Infortunati e squalificati per la prossima partita (Sofascore). */
function TeamMissing({ team, next }: { team: string; next: string }) {
  const { data, err } = useLoad<MissingPlayer[]>(() => sofaTeamMissing(team, next), [team, next]);
  if (err || !data) return null;
  return (
    <section className="card xl:col-span-2">
      <h2 className="mb-2 font-semibold">Indisponibili per la prossima partita</h2>
      <MissingList list={data} />
    </section>
  );
}

export function TeamView() {
  const id = useSearchParams().get("id") ?? "";
  const { data: t, err } = useLoad<TeamPage>(() => teamPage(id), [id]);
  const [tab, setTab] = useState<"partite" | "rosa" | "classifica">("partite");
  const fav = useMemo(() => new Set([id]), [id]);
  if (err) return <div className="page flex flex-col gap-4"><Back /><p className="card text-muted">{err}</p></div>;
  if (!t) return <div className="page flex flex-col gap-4"><Back /><p className="card text-muted">Carico la squadra…</p></div>;
  const groups = new Map<string, TeamPage["players"]>();
  const POS: Record<string, string> = { G: "Portieri", D: "Difensori", M: "Centrocampisti", F: "Attaccanti" };
  for (const p of t.players) groups.set(POS[p.pos ?? ""] ?? "Rosa", [...(groups.get(POS[p.pos ?? ""] ?? "Rosa") ?? []), p]);
  const mainComp = t.comps[0];
  return (
    <div className="page flex flex-col gap-4">
      <Back />
      <section className="card flex flex-wrap items-center gap-4">
        <Crest src={t.team.logo} name={t.team.name} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="page-title">{t.team.name}</h1>
          <p className="text-muted">
            {[t.team.country, t.team.manager && `Allenatore: ${t.team.manager}`].filter(Boolean).join(" · ")}
            {t.team.venue && (
              <>
                {" · "}Stadio:{" "}
                <Link href={stadiumHref({ name: t.team.venue }, t.team.sport)} className="font-medium text-foreground underline decoration-line underline-offset-2 hover:decoration-current">{t.team.venue}</Link>
              </>
            )}
          </p>
          {t.comps.length > 0 && (
            <p className="mt-1 flex flex-wrap gap-1.5">
              {t.comps.slice(0, 6).map((c) => (
                <Link key={c.id} href={compHref(c.id)} className="chip inline-flex items-center gap-1.5 text-[0.85em]">
                  <Crest src={c.logo} name={c.name} size={16} /> {c.name}
                </Link>
              ))}
            </p>
          )}
        </div>
        <div className="flex items-center">
          <FavStar f={{ id, kind: "team", name: t.team.name, logo: t.team.logo, sport: t.team.sport }} size={22} />
          <NotifyBell f={{ id, kind: "team", name: t.team.name, logo: t.team.logo, sport: t.team.sport }} size={20} />
        </div>
      </section>
      <Src s={t.src} />
      <Tabs tabs={[{ id: "partite", label: "Partite" }, { id: "rosa", label: "Rosa" }, ...(mainComp ? [{ id: "classifica" as const, label: "Classifica" }] : [])]} tab={tab} set={setTab} />
      {tab === "partite" && (
        <div className="grid gap-4 xl:grid-cols-2">
          {t.src === "s" && t.next[0] && <TeamMissing team={id} next={t.next[0].id} />}
          <EvCard title="Prossime partite" list={t.next} fav={fav} />
          <EvCard title="Ultimi risultati" list={t.last} fav={fav} />
        </div>
      )}
      {tab === "rosa" && (
        <section className="card">
          {!t.players.length && <p className="text-muted">Rosa non disponibile.</p>}
          {[...groups.entries()].map(([g, list]) => (
            <div key={g} className="mb-4">
              <h2 className="mb-2 text-[0.8em] font-semibold uppercase tracking-wide text-muted">{g}</h2>
              <ul className="grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((p) => {
                  const body = (
                    <>
                      <Crest src={p.photo} name={p.name} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="block text-[0.8em] text-muted">{[p.number && `n. ${p.number}`, p.country, p.age && `${p.age} anni`].filter(Boolean).join(" · ")}</span>
                      </span>
                    </>
                  );
                  return (
                    <li key={p.id || p.name}>
                      {p.id.startsWith("s:") ? <Link href={playerHref(p.id)} className="flex items-center gap-3 rounded-xl p-2 hover:bg-hover">{body}</Link> : <div className="flex items-center gap-3 p-2">{body}</div>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      )}
      {tab === "classifica" && mainComp && <CompTables id={mainComp.id} fav={fav} />}
    </div>
  );
}

function CompTables({ id, fav }: { id: string; fav: Set<string> }) {
  const { data, err } = useLoad<CompPage>(() => compPage(id), [id]);
  if (err) return <p className="card text-muted">{err}</p>;
  if (!data) return <p className="card text-muted">Carico la classifica…</p>;
  if (!data.tables.length) return <p className="card text-muted">Classifica non disponibile.</p>;
  const mine = data.tables.filter((x) => x.rows.some((r) => fav.has(r.team.id)));
  const list = mine.length ? mine : data.tables;
  return <div className="flex max-w-5xl flex-col gap-4">{list.map((t) => <Table key={t.name} t={t} fav={fav} multi={list.length > 1} />)}</div>;
}

/* ---------- competizione ---------- */

export function CompView() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const [season, setSeason] = useState<string | undefined>(undefined);
  const { data: c, err } = useLoad<CompPage>(() => compPage(id, season), [id, season]);
  const [tab, setTab] = useState<"classifica" | "partite" | "giocatori" | "video">("classifica");
  const { state } = useHub();
  const fav = useMemo(() => new Set((state.sport.favs ?? []).filter((f) => f.kind === "team").map((f) => f.id)), [state.sport.favs]);
  const [top, setTop] = useState("");
  if (err) return <div className="page flex flex-col gap-4"><Back /><p className="card text-muted">{err}</p></div>;
  if (!c) return <div className="page flex flex-col gap-4"><Back /><p className="card text-muted">Carico la competizione…</p></div>;
  const list = c.top.find((x) => x.key === top) ?? c.top[0];
  const th = c.comp.colors && /^#[0-9a-f]{6}$/i.test(c.comp.colors.primary) ? { primary: c.comp.colors.primary, secondary: c.comp.colors.secondary || c.comp.colors.primary } : themeOf(id);
  return (
    <div className="page flex flex-col gap-4">
      <Back />
      <section
        className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-2xl p-5 text-white shadow"
        style={{ background: `radial-gradient(120% 140% at 0% 0%, ${th.primary} 0%, ${th.secondary} 60%, #0b0f19 100%)` }}
      >
        {c.comp.logo && (
          // eslint-disable-next-line @next/next/no-img-element -- stemma decorativo sullo sfondo
          <img src={c.comp.logo} alt="" aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-56 w-56 object-contain opacity-[0.12]" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} />
        )}
        <span className="relative rounded-2xl bg-white/95 p-2"><Crest src={c.comp.logo} name={c.comp.name} size={64} /></span>
        <div className="relative min-w-0 flex-1">
          <h1 className="text-[1.8em] font-extrabold leading-tight">{c.comp.name}</h1>
          {c.comp.country && <p className="text-white/75">{c.comp.country}</p>}
        </div>
        {c.seasons.length > 1 && (
          <select className="input relative text-foreground" value={c.season ?? ""} onChange={(e) => setSeason(e.target.value)} aria-label="Stagione">
            {c.seasons.slice(0, 15).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <div className="relative flex items-center rounded-xl bg-white/90 text-foreground">
          <FavStar f={{ id, kind: "comp", name: c.comp.name, logo: c.comp.logo, sport: c.comp.sport }} size={22} />
          <NotifyBell f={{ id, kind: "comp", name: c.comp.name, logo: c.comp.logo, sport: c.comp.sport }} size={20} />
        </div>
      </section>
      <Src s={c.src} />
      <Tabs tabs={[{ id: "classifica", label: "Classifica" }, { id: "partite", label: "Partite" }, { id: "giocatori", label: "Statistiche giocatori" }, ...(c.src === "s" ? [{ id: "video" as const, label: "Video" }] : [])]} tab={tab} set={setTab} />
      {tab === "giocatori" && c.src === "s" && c.season && c.comp.sport === "calcio" && <StatsTable id={id} season={c.season} />}
      {tab === "video" && <CompVideos id={id} />}
      {tab === "classifica" &&
        (c.tables.length ? (
          <div className={`grid gap-4 ${c.tables.length > 1 ? "xl:grid-cols-2" : "max-w-5xl"}`}>{c.tables.map((t) => <Table key={t.name} t={t} fav={fav} multi={c.tables.length > 1} />)}</div>
        ) : (
          <p className="card text-muted">Classifica non disponibile per questa competizione.</p>
        ))}
      {tab === "partite" && (
        <div className="grid gap-4 xl:grid-cols-2">
          <EvCard title="Prossime partite" list={c.next} fav={fav} />
          <EvCard title="Ultimi risultati" list={c.last} fav={fav} />
          {!c.next.length && !c.last.length && <p className="card text-muted">Nessuna partita disponibile.</p>}
        </div>
      )}
      {tab === "giocatori" &&
        (!c.top.length ? (
          <p className="card text-muted">{c.src === "e" ? "Le statistiche dei giocatori arrivano solo da Sofascore, che ora non risponde." : "Statistiche dei giocatori non disponibili."}</p>
        ) : (
          <section className="card flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              {c.top.map((x) => (
                <button key={x.key} className={`chip ${list?.key === x.key ? "chip-active" : ""}`} onClick={() => setTop(x.key)}>{x.label}</button>
              ))}
            </div>
            <ol className="flex flex-col divide-y divide-line">
              {list?.rows.map((r, i) => (
                <li key={r.player.id + i} className="flex items-center gap-3 py-2">
                  <span className="w-6 text-right text-[0.85em] tabular-nums text-muted">{i + 1}</span>
                  <Crest src={r.player.logo} name={r.player.name} size={34} />
                  <span className="min-w-0 flex-1">
                    {linkable(r.player.id) ? <Link href={playerHref(r.player.id)} className="block truncate font-medium hover:underline">{r.player.name}</Link> : <span className="block truncate font-medium">{r.player.name}</span>}
                    {r.team && (
                      <Link href={teamHref(r.team.id)} className="inline-flex items-center gap-1 text-[0.8em] text-muted hover:underline">
                        <Crest src={r.team.logo} name={r.team.name} size={14} /> {r.team.name}
                      </Link>
                    )}
                  </span>
                  {r.extra && <span className="hidden text-[0.8em] text-muted sm:inline">{r.extra}</span>}
                  <span className="w-14 text-right text-[1.1em] font-bold tabular-nums">{r.value}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
    </div>
  );
}

/* ---------- giocatore ---------- */

export function PlayerView() {
  const id = useSearchParams().get("id") ?? "";
  const [pick, setPick] = useState<{ comp: string; season: string } | undefined>(undefined);
  const { data: p, err } = useLoad<PlayerPage>(() => playerPage(id, pick), [id, pick?.comp, pick?.season]);
  const teamId = p?.player.team?.id ?? "";
  const fav = useMemo(() => new Set(teamId ? [teamId] : []), [teamId]);
  if (err) return <div className="page flex flex-col gap-4"><Back /><p className="card text-muted">{err}</p></div>;
  if (!p) return <div className="page flex flex-col gap-4"><Back /><p className="card text-muted">Carico il giocatore…</p></div>;
  const pl = p.player;
  const facts = [
    ["Ruolo", pl.pos],
    ["Maglia", pl.number],
    ["Nazionalità", pl.country],
    ["Età", pl.age && `${pl.age} anni`],
    ["Altezza", pl.height && `${pl.height} cm`],
    ["Piede", pl.foot],
    ["Valore stimato", pl.value],
  ].filter(([, v]) => v) as [string, string][];
  return (
    <div className="page flex flex-col gap-4">
      <Back />
      <section className="card flex flex-wrap items-center gap-4">
        <Crest src={pl.logo} name={pl.name} size={88} />
        <div className="min-w-0 flex-1">
          <h1 className="page-title">{pl.name}</h1>
          {pl.team && (
            <Link href={teamHref(pl.team.id)} className="inline-flex items-center gap-1.5 text-muted hover:underline">
              <Crest src={pl.team.logo} name={pl.team.name} size={18} /> {pl.team.name}
            </Link>
          )}
        </div>
      </section>
      <Src s={p.src} />
      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <section className="card">
          <h2 className="mb-2 font-semibold">Profilo</h2>
          <ul className="flex flex-col">
            {facts.map(([k, v]) => (
              <li key={k} className="flex justify-between border-t border-line py-1.5 first:border-0">
                <span className="text-muted">{k}</span>
                <span className="font-medium">{v}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Statistiche {p.statsOf ? `· ${p.statsOf}` : ""}</h2>
            {p.seasons.length > 1 && (
              <select
                className="input py-1"
                value={pick ? `${pick.comp}|${pick.season}` : `${p.seasons[0].comp.id}|${p.seasons[0].season.id}`}
                onChange={(e) => {
                  const [comp, season] = e.target.value.split("|");
                  setPick({ comp, season });
                }}
                aria-label="Competizione e stagione"
              >
                {p.seasons.slice(0, 40).map((s) => (
                  <option key={`${s.comp.id}|${s.season.id}`} value={`${s.comp.id}|${s.season.id}`}>{s.comp.name} {s.season.name}</option>
                ))}
              </select>
            )}
          </div>
          {!p.stats.length ? (
            <p className="text-muted">Nessuna statistica per questa stagione.</p>
          ) : (
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {p.stats.map((s) => (
                <li key={s.label} className="flex justify-between border-t border-line py-1.5">
                  <span className="text-muted">{s.label}</span>
                  <span className="font-semibold tabular-nums">{s.value}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <EvCard title="Ultime partite" list={p.last} fav={fav} />
    </div>
  );
}

const COLS: { key: keyof PlayerStatRow; label: string; order: string; fmt?: (v: number) => string }[] = [
  { key: "rating", label: "Voto", order: "-rating", fmt: (v) => v.toFixed(2) },
  { key: "appearances", label: "Pres.", order: "-appearances" },
  { key: "minutesPlayed", label: "Minuti", order: "-minutesPlayed" },
  { key: "goals", label: "Gol", order: "-goals" },
  { key: "assists", label: "Assist", order: "-assists" },
  { key: "expectedGoals", label: "xG", order: "-expectedGoals", fmt: (v) => v.toFixed(2) },
];

/** Tabella di tutti i giocatori della competizione, ordinabile per colonna, 50 per pagina. */
function StatsTable({ id, season }: { id: string; season: string }) {
  const [order, setOrder] = useState("-rating");
  const [page, setPage] = useState(0);
  const { data, err } = useLoad(() => sofaCompStats(id, season, order, page * 50), [id, season, order, page]);
  return (
    <section className="card overflow-x-auto p-3">
      <h2 className="mb-2 px-2 font-semibold">Tutti i giocatori</h2>
      {err && <p className="px-2 text-muted">{err}</p>}
      {!data && !err && <p className="px-2 text-muted">Carico…</p>}
      {data && (
        <>
          <table className="w-full text-[0.95em] tabular-nums">
            <thead className="text-left text-[0.8em] text-muted">
              <tr>
                <th className="w-8 px-2 py-1 font-medium">#</th>
                <th className="px-2 font-medium">Giocatore</th>
                {COLS.map((c) => (
                  <th key={c.key} className="px-2 text-right font-medium">
                    <button className={`rounded px-1 hover:bg-hover ${order === c.order ? "font-bold text-foreground" : ""}`} onClick={() => (setOrder(c.order), setPage(0))} aria-pressed={order === c.order}>
                      {c.label}
                      {order === c.order ? " ↓" : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r, i) => (
                <tr key={r.player.id + i} className="border-t border-line">
                  <td className="px-2 py-1.5 text-muted">{page * 50 + i + 1}</td>
                  <td className="px-2">
                    <span className="flex items-center gap-2">
                      <Crest src={r.player.logo} name={r.player.name} size={26} />
                      <span className="min-w-0">
                        <Link href={playerHref(r.player.id)} className="block truncate font-medium hover:underline">{r.player.name}</Link>
                        {r.team && <Link href={teamHref(r.team.id)} className="block truncate text-[0.8em] text-muted hover:underline">{r.team.name}</Link>}
                      </span>
                    </span>
                  </td>
                  {COLS.map((c) => {
                    const v = r[c.key] as number | undefined;
                    return <td key={c.key} className={`px-2 text-right ${order === c.order ? "font-bold" : ""}`}>{typeof v === "number" ? (c.fmt ? c.fmt(v) : v) : "–"}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {data.pages > 1 && (
            <div className="mt-3 flex items-center justify-center gap-2">
              <button className="chip" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Precedenti</button>
              <span className="text-[0.85em] text-muted">Pagina {page + 1} di {data.pages}</span>
              <button className="chip" disabled={page + 1 >= data.pages} onClick={() => setPage(page + 1)}>Successivi ›</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function CompVideos({ id }: { id: string }) {
  const { data, err } = useLoad<Highlight[]>(() => sofaCompMedia(id), [id]);
  if (err) return <p className="card text-muted">{err}</p>;
  if (!data) return <p className="card text-muted">Carico i video…</p>;
  if (!data.length) return <p className="card text-muted">Nessun video per questa competizione.</p>;
  return <Highlights list={data} title="Video e highlights" />;
}
