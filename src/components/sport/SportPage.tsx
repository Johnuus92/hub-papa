"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MapPin, RefreshCw, Trash2, Tv } from "lucide-react";
import { useHub } from "@/lib/store";
import {
  F1_TV,
  LEAGUES,
  leagueOf,
  localWhen,
  tvFor,
  upcoming,
} from "@/lib/sport";
import type { SportFixture, SportTeam } from "@/lib/types";
import { teamsOf, useSportRefresh } from "./useSport";
import ResultsTab from "./ResultsTab";
import { Crest } from "./MatchRow";
import StandingsTab from "./StandingsTab";

const TABS = [
  { id: "squadre", label: "Le mie squadre" },
  { id: "risultati", label: "Risultati" },
  { id: "classifiche", label: "Classifiche" },
] as const;

const dayLabel = (date: string, today: string, tomorrow: string) =>
  date === today
    ? "Oggi"
    : date === tomorrow
      ? "Domani"
      : new Date(date + "T12:00:00").toLocaleDateString("it-IT", {
          weekday: "long",
          day: "numeric",
          month: "long",
        });

/** Sport: squadre preferite, prossime partite con orario e canale, risultati recenti. */
export default function SportPage() {
  const { state, update } = useHub();
  const sport = state.sport;
  const { refresh, busy, errors } = useSportRefresh();
  const router = useRouter();
  const vista = useSearchParams().get("vista");
  const tab = TABS.find((t) => t.id === vista)?.id ?? "squadre";
  const [now, setNow] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ora corrente, solo lato client
    setNow(Date.now());
  }, [sport.fixtures]);

  const set = (p: Partial<typeof sport>) =>
    update((s) => ({ ...s, sport: { ...s.sport, ...p } }));
  const next = useMemo(() => (now ? upcoming(state, now) : []), [state, now]);
  const recent = useMemo(
    () =>
      now
        ? sport.fixtures
            .filter(
              (f) =>
                f.completed && now - new Date(f.date).getTime() < 15 * 86400000,
            )
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 12)
        : [],
    [sport.fixtures, now],
  );
  const iso = (t: number) =>
    new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const today = now ? iso(now) : "";
  const tomorrow = now ? iso(now + 86400000) : "";
  const groups = useMemo(() => {
    const m = new Map<string, SportFixture[]>();
    for (const f of next.slice(0, 40)) {
      const d = localWhen(f).date;
      m.set(d, [...(m.get(d) ?? []), f]);
    }
    return [...m.entries()];
  }, [next]);

  const empty = !sport.teams.length && !sport.f1;
  const leaguesShown = [...new Set([...sport.fixtures.map((f) => f.league)])];

  return (
    <div className="page flex flex-col gap-5">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="page-title">Sport</h1>
          <p className="text-muted">
            Le partite delle tue squadre, risultati in diretta e classifiche.
          </p>
        </div>
        {!empty && tab === "squadre" && (
          <button className="btn" onClick={refresh} disabled={busy}>
            <RefreshCw size={16} className={busy ? "animate-spin" : ""} />{" "}
            {busy ? "Aggiorno…" : "Aggiorna"}
          </button>
        )}
      </header>
      <nav className="flex flex-wrap gap-1.5" aria-label="Sezioni sport">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`chip px-4 py-1.5 ${tab === t.id ? "chip-active" : ""}`}
            aria-pressed={tab === t.id}
            onClick={() =>
              router.replace(
                t.id === "squadre" ? "/sport" : `/sport?vista=${t.id}`,
                { scroll: false },
              )
            }
          >
            {t.label}
          </button>
        ))}
      </nav>
      {tab === "risultati" && <ResultsTab />}
      {tab === "classifiche" && <StandingsTab />}
      {tab === "squadre" && errors.length > 0 && (
        <p className="card text-[0.92em] text-red-700">
          Alcuni dati non sono arrivati: {errors.join(" · ")}
        </p>
      )}

      {tab === "squadre" && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex flex-col gap-5">
            {empty ? (
              <section className="card">
                <h2 className="mb-1 text-[1.15em] font-semibold">
                  Scegli le tue squadre
                </h2>
                <p className="text-muted">
                  Aggiungi una o più squadre (o la Formula 1) dal riquadro qui
                  accanto: le partite compariranno qui, nel calendario e negli
                  avvisi.
                </p>
              </section>
            ) : (
              <section className="card">
                <h2 className="mb-3 text-[1.15em] font-semibold">
                  Prossimi appuntamenti
                </h2>
                {!groups.length && (
                  <p className="text-muted">
                    {busy
                      ? "Carico le partite…"
                      : "Nessuna partita in programma nei prossimi mesi, oppure i dati non sono ancora arrivati: prova «Aggiorna»."}
                  </p>
                )}
                <div className="flex flex-col gap-4">
                  {groups.map(([d, list]) => (
                    <div key={d}>
                      <h3
                        className={`mb-1.5 text-[0.9em] font-semibold first-letter:uppercase ${d === today ? "text-primary" : "text-muted"}`}
                      >
                        {dayLabel(d, today, tomorrow)}
                      </h3>
                      <ul className="flex flex-col gap-2">
                        {list.map((f) => (
                          <FixtureRow
                            key={f.id}
                            f={f}
                            tv={tvFor(state, f.league)}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {recent.length > 0 && (
              <section className="card">
                <h2 className="mb-3 text-[1.15em] font-semibold">
                  Risultati recenti
                </h2>
                <ul className="flex flex-col gap-1.5">
                  {recent.map((f) => (
                    <li
                      key={f.id}
                      className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"
                    >
                      <span className="w-28 shrink-0 text-[0.85em] text-muted">
                        {new Date(f.date).toLocaleDateString("it-IT", {
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        · {f.competition}
                      </span>
                      {f.league !== "f1" && f.id.includes(":") ? (
                        <Link
                          className="font-medium hover:underline"
                          href={`/sport/partita?l=${encodeURIComponent(f.league)}&id=${f.id.split(":").pop()}`}
                        >
                          {f.title}
                        </Link>
                      ) : (
                        <span className="font-medium">{f.title}</span>
                      )}
                      {f.score && (
                        <span className="rounded-md bg-hover px-2 font-bold tabular-nums">
                          {f.score}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="flex flex-col gap-4">
            <TeamPicker
              teams={sport.teams}
              onAdd={(t) => set({ teams: [...sport.teams, t], fetchedAt: 0 })}
            />
            {sport.teams.length > 0 && (
              <section className="card">
                <h2 className="mb-2 font-semibold">Le tue squadre</h2>
                <ul className="flex flex-col gap-1.5">
                  {sport.teams.map((t) => (
                    <li key={t.key} className="flex items-center gap-2">
                      <Crest src={t.logo} name={t.name} size={28} />
                      <span className="flex-1">
                        {t.name}{" "}
                        <span className="text-[0.82em] text-muted">
                          · {leagueOf(t.league)?.name}
                        </span>
                      </span>
                      <button
                        className="btn-icon h-8 w-8"
                        aria-label={`Togli ${t.name}`}
                        onClick={() =>
                          set({
                            teams: sport.teams.filter((x) => x.key !== t.key),
                            fixtures: sport.fixtures.filter(
                              (f) => f.team !== t.key,
                            ),
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="card flex flex-col gap-3">
              <h2 className="font-semibold">Altri sport e avvisi</h2>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={sport.f1}
                  onChange={(e) =>
                    set({
                      f1: e.target.checked,
                      fetchedAt: 0,
                      ...(e.target.checked
                        ? {}
                        : {
                            fixtures: sport.fixtures.filter(
                              (f) => f.team !== "f1",
                            ),
                          }),
                    })
                  }
                />
                Formula 1 (qualifiche, sprint e gare)
              </label>
              <label className="flex flex-col gap-1 text-[0.95em]">
                Avvisi
                <select
                  className="input"
                  value={sport.remind}
                  onChange={(e) =>
                    set({ remind: e.target.value as typeof sport.remind })
                  }
                >
                  <option value="prima">
                    Il giorno della partita e 30 minuti prima
                  </option>
                  <option value="giorno">Solo il giorno della partita</option>
                  <option value="no">Nessun avviso</option>
                </select>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={sport.inCalendar}
                  onChange={(e) => set({ inCalendar: e.target.checked })}
                />
                Mostra le partite nel calendario (anche su Google e iCloud)
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5"
                  checked={sport.sofa !== false}
                  onChange={(e) => set({ sofa: e.target.checked })}
                />
                <span>
                  Dati avanzati da Sofascore nelle partite di calcio (voti,
                  momentum, tiri con xG)
                  <span className="block text-[0.82em] text-muted">
                    Fonte non ufficiale: se non risponde, restano i dati ESPN e
                    le stime dell&apos;hub.
                  </span>
                </span>
              </label>
            </section>
            {(leaguesShown.length > 0 || sport.f1) && (
              <section className="card flex flex-col gap-2">
                <h2 className="font-semibold">Dove vederle</h2>
                <p className="text-[0.85em] text-muted">
                  Canali indicativi per l&apos;Italia (stagione 2026/27). Se li
                  vedi altrove, scrivilo qui.
                </p>
                {[
                  ...leaguesShown.filter((l) => l !== "f1"),
                  ...(sport.f1 ? ["f1"] : []),
                ].map((l) => (
                  <label key={l} className="flex flex-col gap-0.5 text-[0.9em]">
                    <span className="font-medium">
                      {l === "f1" ? "Formula 1" : (leagueOf(l)?.name ?? l)}
                    </span>
                    <input
                      className="input py-1"
                      value={
                        sport.tv[l] ??
                        (l === "f1" ? F1_TV : (leagueOf(l)?.tv ?? ""))
                      }
                      onChange={(e) =>
                        set({ tv: { ...sport.tv, [l]: e.target.value } })
                      }
                    />
                  </label>
                ))}
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function FixtureRow({ f, tv }: { f: SportFixture; tv: string }) {
  const w = localWhen(f);
  return (
    <li className="flex items-start gap-4 rounded-xl border border-line p-3">
      <span className="w-14 shrink-0 text-[1.25em] font-bold tabular-nums">
        {w.time}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{f.title}</span>
        <span className="block text-[0.85em] text-muted">
          {f.competition}
          {f.venue && (
            <>
              {" · "}
              <MapPin size={12} className="inline" /> {f.venue}
            </>
          )}
        </span>
        {tv && (
          <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-hover px-3 py-0.5 text-[0.85em]">
            <Tv size={14} /> {tv}
          </span>
        )}
      </span>
    </li>
  );
}

function TeamPicker({
  teams,
  onAdd,
}: {
  teams: SportTeam[];
  onAdd: (t: SportTeam) => void;
}) {
  const [league, setLeague] = useState("ita.1");
  const [list, setList] = useState<
    { id: string; name: string; logo?: string }[] | null
  >(null);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState("");
  useEffect(() => {
    let dead = false;
    teamsOf(league)
      .then((l) => !dead && (setList(l), setErr("")))
      .catch((e: Error) => !dead && (setList([]), setErr(e.message)));
    return () => {
      dead = true;
    };
  }, [league]);
  const l = leagueOf(league)!;
  const add = () => {
    const t = list?.find((x) => x.id === pick);
    if (!t) return;
    const key = `${l.sport}/${league}/${t.id}`;
    if (!teams.some((x) => x.key === key))
      onAdd({
        key,
        sport: l.sport,
        league,
        id: t.id,
        name: t.name,
        logo: t.logo,
      });
    setPick("");
  };
  return (
    <section className="card flex flex-col gap-2">
      <h2 className="font-semibold">Aggiungi una squadra</h2>
      <label className="flex flex-col gap-1 text-[0.9em]">
        Campionato
        <select
          className="input"
          value={league}
          onChange={(e) => (
            setLeague(e.target.value),
            setList(null),
            setPick("")
          )}
        >
          {LEAGUES.filter((x) => x.pick).map((x) => (
            <option key={x.slug} value={x.slug}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-[0.9em]">
        Squadra
        <select
          className="input"
          value={pick}
          onChange={(e) => setPick(e.target.value)}
          disabled={!list?.length}
        >
          <option value="">
            {list === null
              ? "Carico…"
              : list.length
                ? "Scegli…"
                : "Non disponibile"}
          </option>
          {list?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {err && <p className="text-[0.85em] text-red-700">{err}</p>}
      <button className="btn btn-primary" onClick={add} disabled={!pick}>
        Aggiungi
      </button>
      <p className="text-[0.82em] text-muted">
        Per le squadre di calcio controllo anche coppe ed Europa (Coppa Italia,
        Champions, Europa e Conference League).
      </p>
    </section>
  );
}
