"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Delete } from "lucide-react";
import { dayNumber, pickOfDay, pointsByAttempts } from "@/lib/games/daily";
import { PAROLE } from "@/lib/games/parole";
import { PAROLE5_DIFFICILI, PAROLE6 } from "@/lib/games/parole-difficili";
import { useGame } from "@/lib/games/useGame";
import GameShell from "./GameShell";

type Mark = "giusta" | "presente" | "assente";
interface P {
  guesses: string[];
  current: string;
}
const ROWS = 6;
const KEYS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const COLORS: Record<Mark, string> = { giusta: "#16a34a", presente: "#e5a00d", assente: "#6b7280" };
const EMOJI: Record<Mark, string> = { giusta: "🟩", presente: "🟨", assente: "⬛" };

/** Dal 11 dicembre 2026 parole meno comuni, e da giovedì a domenica di 6 lettere. */
const HARD_FROM = "2026-12-11";
export function wordOfDay(day: string): string {
  if (day < HARD_FROM) return pickOfDay(PAROLE, "parola", day).toUpperCase();
  const wd = new Date(day + "T12:00:00Z").getUTCDay();
  const six = wd === 0 || wd >= 4;
  return pickOfDay(six ? PAROLE6 : PAROLE5_DIFFICILI, "parola", day).toUpperCase();
}

export function score(guess: string, answer: string): Mark[] {
  const n = answer.length;
  const res: Mark[] = Array(n).fill("assente");
  const left: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    if (guess[i] === answer[i]) res[i] = "giusta";
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < n; i++) {
    if (res[i] === "giusta") continue;
    if (left[guess[i]]) {
      res[i] = "presente";
      left[guess[i]]--;
    }
  }
  return res;
}

/** Regola fissa: le lettere già scoperte vanno riusate (le verdi allo stesso posto). Restituisce il motivo se il tentativo non vale. */
function hardRule(guess: string, prev: string[], answer: string): string | null {
  for (const g of prev) {
    const m = score(g, answer);
    for (let i = 0; i < g.length; i++) if (m[i] === "giusta" && guess[i] !== g[i]) return `La ${i + 1}ª lettera deve essere ${g[i]}`;
    const need: Record<string, number> = {};
    m.forEach((k, i) => k !== "assente" && (need[g[i]] = (need[g[i]] ?? 0) + 1));
    for (const [ch, cnt] of Object.entries(need)) if (guess.split("").filter((x) => x === ch).length < cnt) return `Devi usare la lettera ${ch}`;
  }
  if (prev.includes(guess)) return "Hai già provato questa parola";
  if (!/[AEIOU]/.test(guess)) return "Serve almeno una vocale";
  return null;
}

export default function Parola() {
  const { day, progress, save, result, finish } = useGame<P>("parola", () => ({ guesses: [], current: "" }));
  const answer = day ? wordOfDay(day) : "";
  const L = answer.length || 5;
  const [warn, setWarn] = useState("");
  const p = useMemo(() => progress ?? { guesses: [], current: "" }, [progress]);
  const over = !!result;

  const press = useCallback(
    (k: string) => {
      if (over || !day) return;
      if (k === "INVIO") {
        if (p.current.length !== L) return;
        const why = hardRule(p.current, p.guesses, answer);
        if (why) return setWarn(why);
        setWarn("");
        const guesses = [...p.guesses, p.current];
        save({ guesses, current: "" });
        const won = p.current === answer;
        if (won || guesses.length === ROWS) {
          const grid = guesses.map((g) => score(g, answer).map((m) => EMOJI[m]).join("")).join("\n");
          finish({
            points: pointsByAttempts(won, guesses.length),
            solved: won,
            attempts: guesses.length,
            seconds: null,
            share: `Parola del giorno n° ${dayNumber(day)} · ${won ? guesses.length : "X"}/6\n${grid}`,
          });
        }
        return;
      }
      setWarn("");
      if (k === "CANC") return save({ ...p, current: p.current.slice(0, -1) });
      if (/^[A-Z]$/.test(k) && p.current.length < L) save({ ...p, current: p.current + k });
    },
    [over, day, p, save, answer, finish, L],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest?.("input,textarea,[role=dialog]")) return;
      if (e.key === "Enter") press("INVIO");
      else if (e.key === "Backspace") press("CANC");
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  const keyMark: Record<string, Mark> = {};
  for (const g of p.guesses)
    score(g, answer).forEach((m, i) => {
      const prev = keyMark[g[i]];
      if (prev === "giusta" || (prev === "presente" && m === "assente")) return;
      keyMark[g[i]] = m;
    });

  return (
    <GameShell
      game="parola"
      day={day}
      result={result}
      aside={
        <section className="card text-[0.92em]">
          <h2 className="mb-2 font-semibold">Come si gioca</h2>
          <p>Scrivi una parola di {L} lettere e premi Invio. I colori ti dicono quanto ci sei andato vicino:</p>
          <ul className="mt-2 flex flex-col gap-1">
            <li><Swatch m="giusta" /> lettera giusta al posto giusto</li>
            <li><Swatch m="presente" /> lettera presente ma in un altro posto</li>
            <li><Swatch m="assente" /> lettera che non c&apos;è</li>
          </ul>
          <p className="mt-2">Le lettere scoperte vanno sempre riusate, le verdi allo stesso posto. Da giovedì a domenica la parola è di 6 lettere.</p>
          <p className="mt-2 text-muted">Punti: 6 se indovini al primo tentativo, 1 al sesto. Gli accenti non contano.</p>
          {result && <p className="mt-2">La parola era <b>{answer}</b>.</p>}
        </section>
      }
    >
      <div className="mx-auto flex max-w-md flex-col items-center gap-6">
        <div className="grid gap-1.5" role="grid" aria-label="Tentativi">
          {Array.from({ length: ROWS }, (_, r) => {
            const word = r < p.guesses.length ? p.guesses[r] : r === p.guesses.length ? p.current : "";
            const marks = r < p.guesses.length ? score(word, answer) : null;
            return (
              <div key={r} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${L}, minmax(0, 1fr))` }} role="row">
                {Array.from({ length: L }, (_, i) => (
                  <div
                    key={i}
                    role="gridcell"
                    className={`flex h-14 w-14 items-center justify-center rounded-xl text-[1.6em] font-bold uppercase sm:h-16 sm:w-16 ${marks ? "text-white" : word[i] ? "border-2 border-foreground/50" : "border-2 border-line"}`}
                    style={marks ? { background: COLORS[marks[i]] } : undefined}
                    aria-label={word[i] ? `${word[i]}${marks ? `, ${marks[i]}` : ""}` : "vuota"}
                  >
                    {word[i] ?? ""}
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <p className="min-h-[1.4em] text-center font-medium text-red-600" role="status">{warn}</p>

        <div className="flex w-full flex-col gap-1.5" aria-label="Tastiera">
          {KEYS.map((row, ri) => (
            <div key={row} className="flex justify-center gap-1.5">
              {ri === 2 && <Key label="Invio" wide onClick={() => press("INVIO")} />}
              {row.split("").map((k) => (
                <Key key={k} label={k} mark={keyMark[k]} onClick={() => press(k)} />
              ))}
              {ri === 2 && <Key label={<Delete size={18} />} aria="Cancella" wide onClick={() => press("CANC")} />}
            </div>
          ))}
        </div>
      </div>
    </GameShell>
  );
}

function Swatch({ m }: { m: Mark }) {
  return <span className="mr-1 inline-block h-3.5 w-3.5 rounded align-middle" style={{ background: COLORS[m] }} />;
}

function Key({ label, mark, wide, aria, onClick }: { label: React.ReactNode; mark?: Mark; wide?: boolean; aria?: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={aria}
      className={`flex h-12 items-center justify-center rounded-lg font-semibold ${wide ? "px-3 text-[0.85em]" : "w-9 sm:w-10"} ${mark ? "text-white" : "bg-hover hover:brightness-95"}`}
      style={mark ? { background: COLORS[mark] } : undefined}
    >
      {label}
    </button>
  );
}
