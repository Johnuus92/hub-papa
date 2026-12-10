"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { dayNumber, normalizeAnswer, pickOfDay, pointsByAttempts } from "@/lib/games/daily";
import { CANZONI } from "@/lib/games/canzoni";
import { useGame } from "@/lib/games/useGame";
import GameShell from "./GameShell";
import { Attempts, GuessInput, Hint, MAX_TRIES, shareRow } from "./GuessGame";

interface P {
  guesses: string[];
}
const SECONDS = [1, 2, 4, 7, 11, 16];
const label = (c: { title: string; artist: string }) => `${c.title} – ${c.artist}`;
const OPTIONS = [...new Set(CANZONI.map(label))].sort((a, b) => a.localeCompare(b, "it"));

export default function Canzone() {
  const { day, progress, save, result, finish } = useGame<P>("canzone", () => ({ guesses: [] }));
  const song = day ? pickOfDay(CANZONI, "canzone", day) : null;
  const guesses = progress?.guesses ?? [];
  const over = !!result;
  const limit = over ? 30 : SECONDS[Math.min(guesses.length, SECONDS.length - 1)];
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [err, setErr] = useState(false);

  const correct = (g: string) => !!song && g !== "" && normalizeAnswer(g.split(" – ")[0]) === normalizeAnswer(song.title);

  const guess = (g: string) => {
    if (!song || over) return;
    const next = [...guesses, g];
    save({ guesses: next });
    const won = correct(g);
    if (won || next.length >= MAX_TRIES)
      finish({ points: pointsByAttempts(won, next.length), solved: won, attempts: next.length, seconds: null, share: `Indovina la canzone n° ${dayNumber(day)} · ${won ? next.length : "X"}/6 🎵\n${shareRow(next, correct)}` });
  };

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const tick = () => {
      setPos(a.currentTime);
      if (a.currentTime >= limit) {
        a.pause();
        setPlaying(false);
      }
    };
    a.addEventListener("timeupdate", tick);
    return () => a.removeEventListener("timeupdate", tick);
  }, [limit]);

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
      return;
    }
    a.currentTime = 0;
    try {
      await a.play();
      setPlaying(true);
    } catch {
      setErr(true);
    }
  };

  return (
    <GameShell
      game="canzone"
      day={day}
      result={result}
      aside={
        <section className="card flex flex-col gap-2 text-[0.92em]">
          <h2 className="font-semibold">Come si gioca</h2>
          <p>Premi ▶ e ascolta l&apos;inizio. Scrivi il titolo (ti suggerisco quelli possibili) oppure salta per ascoltarne un pezzo più lungo: 1, 2, 4, 7, 11 e 16 secondi.</p>
          <p className="text-muted">Punti: 6 al primo tentativo, 1 al sesto. Anteprime audio da iTunes.</p>
          {over && song && <p>Era <b>{song.title}</b> di <b>{song.artist}</b> ({song.year}). Ora puoi ascoltare 30 secondi.</p>}
        </section>
      }
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        {day && <audio ref={audio} src={`/api/giochi/canzone?day=${day}`} preload="auto" onError={() => setErr(true)} onEnded={() => setPlaying(false)} />}
        <div className="flex items-center gap-4 rounded-2xl bg-surface p-5">
          <button onClick={toggle} disabled={err} className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg disabled:opacity-40" aria-label={playing ? "Pausa" : "Ascolta"}>
            {playing ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="relative h-3 overflow-hidden rounded-full bg-hover">
              <div className="absolute inset-y-0 left-0 bg-primary/30" style={{ width: `${(limit / 16) * 100}%`, maxWidth: "100%" }} />
              <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${(Math.min(pos, limit) / (over ? 30 : 16)) * 100}%` }} />
              {!over && SECONDS.map((s) => <div key={s} className="absolute inset-y-0 w-px bg-background" style={{ left: `${(s / 16) * 100}%` }} />)}
            </div>
            <div className="mt-1 text-[0.85em] text-muted">{err ? "L'audio di oggi non si carica. Riprova più tardi." : `Puoi ascoltare ${limit} secondi`}</div>
          </div>
        </div>
        <Hint show={guesses.length >= 3 || over}>Anno di uscita: <b>{song?.year}</b></Hint>
        <Hint show={guesses.length >= 5 || over}>L&apos;artista inizia per <b>{song?.artist[0]}</b></Hint>
        <GuessInput options={OPTIONS} disabled={over || !song} onGuess={guess} onSkip={() => guess("")} placeholder="Titolo della canzone" />
        <Attempts guesses={guesses} correct={correct} />
      </div>
    </GameShell>
  );
}
