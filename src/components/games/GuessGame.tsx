"use client";

import { Lightbulb } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { normalizeAnswer } from "@/lib/games/daily";

export const MAX_TRIES = 6;

/** Campo per i tentativi con suggerimenti, usato da «Indovina il luogo» e «Indovina la canzone». */
export function GuessInput({ options, disabled, onGuess, onSkip, placeholder }: { options: string[]; disabled: boolean; onGuess: (g: string) => void; onSkip: () => void; placeholder: string }) {
  const [text, setText] = useState("");
  const q = normalizeAnswer(text);
  const matches = q.length >= 2 ? options.filter((o) => normalizeAnswer(o).includes(q)).slice(0, 6) : [];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onGuess(text.trim());
    setText("");
  };
  return (
    <form onSubmit={submit} className="relative flex w-full gap-2">
      <div className="relative min-w-0 flex-1">
        <input className="input w-full" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} disabled={disabled} aria-label="Il tuo tentativo" autoComplete="off" />
        {matches.length > 0 && !options.includes(text) && (
          <ul className="absolute right-0 bottom-full left-0 z-10 mb-1 overflow-hidden rounded-xl border border-line bg-background shadow-lg">
            {matches.map((m) => (
              <li key={m}>
                <button type="button" className="w-full px-3 py-2 text-left hover:bg-hover" onClick={() => setText(m)}>{m}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button className="btn btn-primary" disabled={disabled}>Prova</button>
      <button type="button" className="btn" disabled={disabled} onClick={onSkip}>Salta</button>
    </form>
  );
}

export function Attempts({ guesses, correct }: { guesses: string[]; correct: (g: string) => boolean }) {
  return (
    <ol className="flex w-full flex-col gap-1.5">
      {Array.from({ length: MAX_TRIES }, (_, i) => {
        const g = guesses[i];
        const ok = g != null && correct(g);
        return (
          <li key={i} className={`flex h-10 items-center gap-2 rounded-xl px-3 ${g == null ? "border border-dashed border-line" : ok ? "bg-primary/15 font-semibold text-primary" : "bg-hover"}`}>
            <span className="w-5 text-muted">{i + 1}</span>
            {g == null ? "" : g === "" ? <span className="text-muted">Saltato</span> : <span>{ok ? "✓ " : "✗ "}{g}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function Hint({ show, children }: { show: boolean; children: ReactNode }) {
  return show ? <div className="flex items-start gap-2 rounded-xl bg-surface px-3 py-2 text-[0.95em]"><Lightbulb size={16} className="mt-0.5 shrink-0 text-accent" /> <span>{children}</span></div> : null;
}

export const shareRow = (guesses: string[], correct: (g: string) => boolean) =>
  guesses.map((g) => (correct(g) ? "🟩" : g === "" ? "⬜" : "🟥")).join("") + "⬛".repeat(Math.max(0, MAX_TRIES - guesses.length));
