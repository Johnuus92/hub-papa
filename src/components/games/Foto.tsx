"use client";

import { useState } from "react";
import { photoUrl, photoQueryUrl, type PhotoQuery } from "@/lib/games/wikiPhoto";
import { dayNumber, normalizeAnswer, pickOfDay, pointsByAttempts } from "@/lib/games/daily";
import { LUOGHI } from "@/lib/games/luoghi";
import { useGame } from "@/lib/games/useGame";
import GameShell from "./GameShell";
import { Attempts, GuessInput, Hint, MAX_TRIES, shareRow } from "./GuessGame";

interface P {
  guesses: string[];
}
const BLUR = [30, 20, 13, 8, 4, 2];
const NAMES = LUOGHI.map((l) => l.name).sort((a, b) => a.localeCompare(b, "it"));

export default function Foto() {
  const { day, progress, save, result, finish } = useGame<P>("foto", () => ({ guesses: [] }));
  const [imgErr, setImgErr] = useState(false);
  // Se il nostro server non riesce a prendere la foto, la chiede direttamente il browser a Wikipedia.
  const [direct, setDirect] = useState<string | null>(null);
  const onImgError = () => {
    if (direct || !place) return setImgErr(true);
    fetch(photoQueryUrl(place.wiki), { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? (r.json() as Promise<PhotoQuery>) : Promise.reject()))
      .then((d) => {
        const u = photoUrl(d);
        if (u) setDirect(u);
        else setImgErr(true);
      })
      .catch(() => setImgErr(true));
  };
  const place = day ? pickOfDay(LUOGHI, "foto", day) : null;
  const guesses = progress?.guesses ?? [];
  const over = !!result;
  const correct = (g: string) => !!place && g !== "" && [place.name, ...(place.aliases ?? [])].some((a) => normalizeAnswer(a) === normalizeAnswer(g));

  const guess = (g: string) => {
    if (!place || over) return;
    const next = [...guesses, g];
    save({ guesses: next });
    const won = correct(g);
    if (won || next.length >= MAX_TRIES)
      finish({ points: pointsByAttempts(won, next.length), solved: won, attempts: next.length, seconds: null, share: `Indovina il luogo n° ${dayNumber(day)} · ${won ? next.length : "X"}/6\n${shareRow(next, correct)}` });
  };

  const blur = over ? 0 : BLUR[Math.min(guesses.length, BLUR.length - 1)];

  return (
    <GameShell
      game="foto"
      day={day}
      result={result}
      aside={
        <section className="card flex flex-col gap-2 text-[0.92em]">
          <h2 className="font-semibold">Come si gioca</h2>
          <p>Scrivi il nome del luogo: ti suggerisco quelli possibili mentre scrivi. A ogni errore la foto diventa più nitida e arrivano degli indizi.</p>
          <p className="text-muted">Punti: 6 al primo tentativo, 1 al sesto.</p>
          {over && place && (
            <p>
              Era <b>{place.name}</b> ({place.where}, {place.country}).{" "}
              <a className="underline" href={`https://it.wikipedia.org/wiki/${encodeURIComponent(place.wiki.replace(/ /g, "_"))}`} target="_blank" rel="noreferrer">Leggi su Wikipedia</a>. Foto da Wikimedia Commons, licenza indicata sulla pagina.
            </p>
          )}
        </section>
      }
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="relative flex aspect-[16/9] max-h-[52vh] w-full items-center justify-center overflow-hidden rounded-2xl bg-surface">
          {day && !imgErr ? (
            // eslint-disable-next-line @next/next/no-img-element -- immagine servita dal nostro server, già ridimensionata
            <img src={direct ?? `/api/giochi/foto?day=${day}`} alt={over ? place?.name ?? "" : "Luogo misterioso"} className="h-full w-full object-cover transition-[filter] duration-700" style={{ filter: `blur(${blur}px)`, transform: blur ? "scale(1.08)" : undefined }} referrerPolicy="no-referrer" onError={onImgError} />
          ) : (
            <p className="p-6 text-center text-muted">{imgErr ? "La foto di oggi non si carica. Riprova più tardi." : "Carico la foto…"}</p>
          )}
        </div>
        <Hint show={guesses.length >= 2 || over}>Si trova in: <b>{place?.country}</b></Hint>
        <Hint show={guesses.length >= 4 || over}>Zona: <b>{place?.where}</b></Hint>
        <GuessInput options={NAMES} disabled={over || !place} onGuess={guess} onSkip={() => guess("")} placeholder="Che posto è?" />
        <Attempts guesses={guesses} correct={correct} />
      </div>
    </GameShell>
  );
}
