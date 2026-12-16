"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Maximize2, X } from "lucide-react";
import { dayNumber } from "@/lib/games/daily";
import { apiFetch } from "@/lib/apiFetch";
import { commonsThumb, doveQueryUrl, parseDove, ROUNDS, verifiedRounds, YEAR_MIN, type DoveRound } from "@/lib/games/dove";
import { useGame } from "@/lib/games/useGame";
import GameShell from "./GameShell";
import type { LatLon } from "./GuessMap";

const GuessMap = dynamic(() => import("./GuessMap"), { ssr: false, loading: () => <div className="h-full min-h-72 w-full animate-pulse rounded-2xl bg-surface" /> });

type Round = DoveRound;
interface Guess {
  lat: number;
  lon: number;
  year: number;
  km: number;
  pts: number;
}
interface P {
  v?: number; // versione delle foto: le partite iniziate con la vecchia fonte ripartono da capo
  guesses: Guess[];
}
const V = 5; // 5: foto anche dalla Library of Congress, scelte con l'IA


/** Distanza in km tra due punti (formula dell'emisenoverso). */
function km(a: LatLon, b: LatLon) {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Punti di una manche: fino a 500 per il luogo e 500 per l'anno. */
export const placePts = (d: number) => Math.round(500 * Math.exp(-d / 900));
export const yearPts = (dy: number) => Math.round(500 * Math.exp(-dy / 7));
/** Totale (max 5000) → punti di classifica 0–6. */
const toSix = (t: number) => (t >= 4300 ? 6 : t >= 3600 ? 5 : t >= 2900 ? 4 : t >= 2100 ? 3 : t >= 1300 ? 2 : t > 0 ? 1 : 0);
const square = (p: number) => (p >= 850 ? "🟩" : p >= 550 ? "🟨" : p >= 250 ? "🟧" : "🟥");
const fmtKm = (d: number) => (d < 1 ? "meno di 1 km" : `${Math.round(d).toLocaleString("it-IT")} km`);

export default function DoveQuando() {
  const { day, progress, save, result, finish } = useGame<P>("dove", () => ({ v: V, guesses: [] }));
  const [rounds, setRounds] = useState<Round[] | null>(null);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState<LatLon | null>(null);
  const [year, setYear] = useState(1960);
  const [zoom, setZoom] = useState(false);
  // fino all'anno in corso (calcolato nel browser)
  const [YEAR_MAX, setYearMax] = useState(2026);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- anno corrente, solo lato client
    setYearMax(new Date().getFullYear());
  }, []);
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    if (!day) return;
    // prima il nostro server; se non risponde, il browser chiede direttamente a Wikidata (stessa scelta del giorno)
    const direct = () =>
      fetch(doveQueryUrl(), { headers: { Accept: "application/sparql-results+json" } })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d: { results: { bindings: Record<string, { value: string } | undefined>[] } }) => {
          const pool = parseDove(d.results.bindings);
          if (pool.length < ROUNDS) throw new Error("vuoto");
          return verifiedRounds(pool, day, (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))));
        })
        .then(setRounds);
    apiFetch(`/api/giochi/dove?day=${day}&v=${V}`, { signal: AbortSignal.timeout(110000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { rounds?: Round[] }) => (d.rounds?.length ? setRounds(d.rounds) : Promise.reject(new Error("vuoto"))))
      .catch(() => direct())
      .catch(() => setErr("Le foto di oggi non si caricano: Wikidata non risponde. Riprova tra qualche minuto."));
  }, [day]);

  const guesses = progress?.v === V ? progress.guesses : [];
  const over = !!result;
  // manche mostrata: quella in corso, oppure l'ultima giocata finché non si passa alla successiva
  const [viewing, setViewing] = useState<number | null>(null);
  const idx = Math.min(viewing ?? guesses.length, ROUNDS - 1);
  const round = rounds?.[idx];
  const done = guesses[idx];
  const total = guesses.reduce((t, g) => t + g.pts, 0);

  const confirm = () => {
    if (!round || !pick || done) return;
    const d = km(pick, round);
    const g: Guess = { ...pick, year, km: d, pts: placePts(d) + yearPts(Math.abs(year - round.year)) };
    const next = [...guesses, g];
    save({ v: V, guesses: next });
    setViewing(idx);
    if (next.length === ROUNDS) {
      const t = next.reduce((s, x) => s + x.pts, 0);
      finish({ points: toSix(t), solved: t >= 2100, attempts: ROUNDS, seconds: null, share: `Dove e quando n° ${dayNumber(day)} · ${t.toLocaleString("it-IT")}/5.000\n${next.map((x) => square(x.pts)).join("")}` });
    }
  };
  const nextRound = () => {
    setViewing(null);
    setPick(null);
    setYear(1960);
    setImgErr(false);
  };

  // foto direttamente da Wikimedia; se non si carica, tramite il nostro server
  const [viaServer, setViaServer] = useState<string | null>(null);
  const photo = !round ? "" : round.img ? round.img : viaServer === round.file ? `/api/giochi/dove/foto?file=${encodeURIComponent(round.file)}` : commonsThumb(round.file);
  const onImgError = () => (round && round.file && viaServer !== round.file ? setViaServer(round.file) : setImgErr(true));

  return (
    <GameShell
      game="dove"
      day={day}
      result={result}
      aside={
        <section className="card flex flex-col gap-2 text-[0.92em]">
          <h2 className="font-semibold">Come si gioca</h2>
          <p>Cinque foto storiche, dal {YEAR_MIN} al {YEAR_MAX}. Per ognuna clicca sulla mappa dove pensi sia stata scattata e scegli l&apos;anno.</p>
          <p className="text-muted">Fino a 500 punti per il luogo e 500 per l&apos;anno: massimo 5.000. In classifica valgono da 0 a 6.</p>
          {guesses.length > 0 && (
            <ol className="mt-1 flex flex-col gap-1">
              {guesses.map((g, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span>{square(g.pts)}</span>
                  <button className="flex-1 truncate text-left hover:underline" onClick={() => setViewing(i)}>{rounds?.[i]?.title ?? `Foto ${i + 1}`}</button>
                  <span className="tabular-nums">{g.pts}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="text-[0.85em] text-muted">Foto d&apos;archivio libere: Library of Congress e Wikimedia Commons (dati da Wikidata).</p>
        </section>
      }
    >
      {err ? (
        <p className="card text-muted">{err}</p>
      ) : !round ? (
        <div className="h-96 animate-pulse rounded-2xl bg-surface" />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3 text-[0.95em]">
            <span className="font-semibold">Foto {idx + 1} di {ROUNDS}</span>
            <span className="text-muted">Totale: {total.toLocaleString("it-IT")} punti</span>
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-black">
              {imgErr ? (
                <p className="p-6 text-center text-white/80">Questa foto non si carica. Puoi comunque provare a indovinare dagli indizi dopo, oppure riprova più tardi.</p>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- immagine servita dal nostro server
                <img key={photo} src={photo} alt={done ? round.title : "Foto storica misteriosa"} className="h-full w-full object-contain" onError={onImgError} referrerPolicy="no-referrer" />
              )}
              {!imgErr && (
                <button className="btn-icon absolute right-2 top-2 bg-black/50 text-white" onClick={() => setZoom(true)} aria-label="Ingrandisci la foto"><Maximize2 size={18} /></button>
              )}
            </div>
            <div className="min-h-80">
              <GuessMap guess={done ?? pick} answer={done ? round : null} onPick={setPick} disabled={!!done} />
            </div>
          </div>

          {!done ? (
            <div className="card flex flex-col gap-3">
              <label className="flex flex-col gap-2">
                <span className="flex items-baseline justify-between">
                  <span className="font-medium">In che anno?</span>
                  <span className="text-[1.6em] font-bold tabular-nums">{year}</span>
                </span>
                <input type="range" min={YEAR_MIN} max={YEAR_MAX} value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Anno" />
                <span className="flex justify-between text-[0.8em] text-muted"><span>{YEAR_MIN}</span><span>{YEAR_MAX}</span></span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn-icon" onClick={() => setYear((y) => Math.max(YEAR_MIN, y - 1))} aria-label="Anno prima">−</button>
                <button className="btn-icon" onClick={() => setYear((y) => Math.min(YEAR_MAX, y + 1))} aria-label="Anno dopo">+</button>
                <span className="flex-1 text-[0.9em] text-muted">{pick ? "Punto scelto sulla mappa." : "Clicca sulla mappa per indicare il luogo."}</span>
                <button className="btn btn-primary" disabled={!pick} onClick={confirm}>Conferma</button>
              </div>
            </div>
          ) : (
            <div className="card flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-[1.15em] font-semibold">{round.title}</span>
                <span className="text-muted">{round.year}{round.country ? ` · ${round.country}` : ""}</span>
              </div>
              {round.caption && round.caption !== round.title && <p className="text-[0.92em] text-muted">{round.caption}</p>}
              <p className="text-[0.8em] text-muted">
                Fonte: {round.link ? <a className="underline" href={round.link} target="_blank" rel="noreferrer">{round.source ?? "archivio"}</a> : round.source ?? "Wikimedia Commons"}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <div><span className="text-muted">Distanza:</span> <b>{fmtKm(done.km)}</b> ({placePts(done.km)} pt)</div>
                <div><span className="text-muted">Anno:</span> <b>{done.year}</b>, {done.year === round.year ? "esatto!" : `${Math.abs(done.year - round.year)} anni di differenza`} ({yearPts(Math.abs(done.year - round.year))} pt)</div>
                <div><span className="text-muted">Manche:</span> <b>{done.pts}</b> / 1.000</div>
              </div>
              <div className="flex flex-wrap gap-2">
                {round.wiki && <a className="btn py-1" href={`https://it.wikipedia.org/wiki/${encodeURIComponent(round.wiki)}`} target="_blank" rel="noreferrer">Leggi su Wikipedia</a>}
                {!over && guesses.length < ROUNDS && <button className="btn btn-primary" onClick={nextRound}>Prossima foto</button>}
                {over && idx < ROUNDS - 1 && <button className="btn" onClick={() => setViewing(idx + 1)}>Foto successiva</button>}
              </div>
            </div>
          )}
        </div>
      )}

      {zoom && (
        <div className="fixed inset-0 z-[5000] flex items-center justify-center bg-black/95 p-4" onClick={() => setZoom(false)} role="dialog" aria-label="Foto ingrandita">
          {/* eslint-disable-next-line @next/next/no-img-element -- stessa foto, a tutto schermo */}
          <img src={photo} alt="" className="max-h-full max-w-full object-contain" />
          <button className="btn-icon absolute right-4 top-4 bg-white/20 text-white" aria-label="Chiudi"><X size={20} /></button>
        </div>
      )}
    </GameShell>
  );
}
