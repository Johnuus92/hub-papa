"use client";

import { useEffect, useMemo, useState } from "react";
import { Cpu, Flag, Lightbulb, RotateCcw, Undo2 } from "lucide-react";
import { computerMove } from "@/lib/chess/ai";
import type { Level } from "@/lib/chess/engine";
import { outcome, replay, resultText } from "@/lib/chess/online";
import Board from "./Board";
import { CREDIT, Captured, MoveList, ReviewBar, lastOf, useReview } from "./Parts";

const KEY = "hub:scacchi";
const LEVELS: { id: Level; label: string; desc: string }[] = [
  { id: 1, label: "Facile", desc: "Gioca in modo semplice e sbaglia spesso" },
  { id: 2, label: "Medio", desc: "Vede le mosse più ovvie" },
  { id: 3, label: "Difficile", desc: "Ragiona qualche mossa avanti" },
];

interface Saved {
  moves: string[];
  level: Level;
  color: "w" | "b";
  resigned?: boolean;
}

export default function VsComputer() {
  const [g, setG] = useState<Saved>({ moves: [], level: 2, color: "w" });
  const [loaded, setLoaded] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [hint, setHint] = useState("");

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- partita salvata nel browser
      if (s && Array.isArray(s.moves)) setG(s);
    } catch {
      /* partita nuova */
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(g));
  }, [g, loaded]);

  const chess = useMemo(() => replay(g.moves), [g.moves]);
  const r = useReview(g.moves);
  const fen = chess.fen();
  const end = outcome(chess) ?? (g.resigned ? { result: g.color === "w" ? "0-1" : "1-0", reason: "abbandono" } : null);
  const myTurn = !end && chess.turn() === g.color;
  const over = !!end;
  const turn = chess.turn();

  // tocca al computer
  useEffect(() => {
    if (!loaded || over || turn === g.color) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- il computer sta pensando
    setThinking(true);
    const started = Date.now();
    void computerMove(fen, g.level).then((san) => {
      // una piccola pausa: una risposta istantanea sembra finta
      const wait = Math.max(0, 450 - (Date.now() - started));
      setTimeout(() => {
        if (!alive) return;
        setThinking(false);
        if (san) setG((s) => (s.moves.length === g.moves.length ? { ...s, moves: [...s.moves, san] } : s));
      }, wait);
    });
    return () => {
      alive = false;
    };
  }, [fen, loaded, over, turn, g.color, g.level, g.moves.length]);

  const move = (m: { from: string; to: string; promotion?: string }) => {
    try {
      const c = replay(g.moves);
      const done = c.move(m);
      setHint("");
      setG((s) => ({ ...s, moves: [...s.moves, done.san] }));
    } catch {
      /* mossa non valida: la scacchiera non la propone */
    }
  };

  const undo = () => {
    // si torna all'ultima volta in cui toccava a te
    let n = g.moves.length - 1;
    while (n >= 0 && (n % 2 === 0 ? "w" : "b") !== g.color) n--;
    setHint("");
    setG((s) => ({ ...s, moves: s.moves.slice(0, Math.max(0, n)), resigned: false }));
  };

  const newGame = (color: "w" | "b" = g.color, level: Level = g.level) => {
    setHint("");
    setG({ moves: [], color, level });
  };

  const askHint = async () => {
    setHint("…");
    const san = await computerMove(fen, 3);
    setHint(san ? `Prova ${san}` : "");
  };

  const status = end
    ? resultText(end.result, end.reason, g.color)
    : thinking
      ? "Il computer sta pensando…"
      : chess.inCheck()
        ? "Scacco! Tocca a te"
        : "Tocca a te";

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,min(68vh,660px))_minmax(280px,1fr)]">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="flex items-center gap-2 font-semibold"><Cpu size={18} className="text-muted" /> Computer · {LEVELS[g.level - 1].label}</span>
          <Captured chess={chess} color={g.color === "w" ? "b" : "w"} />
        </div>
        <Board fen={r.chess.fen()} orientation={g.color} movable={myTurn && !thinking && r.live ? g.color : null} lastMove={lastOf(r.chess)} animate={r.animate} replayKey={r.replayKey} review={!r.live} onMove={move} />
        <p className="px-1 text-[0.75em] text-muted">{CREDIT}</p>
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="font-semibold">Tu ({g.color === "w" ? "Bianco" : "Nero"})</span>
          <Captured chess={chess} color={g.color} />
        </div>
      </div>

      <aside className="card flex flex-col gap-4" data-tour="scacchi-pannello">
        <div className={`rounded-xl px-4 py-3 text-[1.1em] font-semibold ${end ? "bg-accent/15" : myTurn ? "bg-primary/15 text-primary" : "bg-hover"}`} aria-live="polite">
          {status}
          {thinking && <span className="chess-think ml-2" aria-hidden><i /><i /><i /></span>}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[0.85em] font-medium text-muted">Livello</span>
          <div className="flex flex-wrap gap-2">
            {LEVELS.map((l) => (
              <button key={l.id} className={`chip ${g.level === l.id ? "chip-active" : ""}`} title={l.desc} onClick={() => setG((s) => ({ ...s, level: l.id }))}>{l.label}</button>
            ))}
          </div>
          <span className="text-[0.85em] text-muted">{LEVELS[g.level - 1].desc}. Si può cambiare anche a partita in corso.</span>
        </div>

        <ReviewBar r={r} total={g.moves.length} />
        <MoveList moves={g.moves} shown={r.shown} onPick={r.go} />

        {hint && <p className="rounded-xl bg-accent/10 px-3 py-2 text-[0.95em]"><Lightbulb size={15} className="mr-1 inline text-accent" />{hint}</p>}

        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={undo} disabled={thinking || g.moves.length === 0}><Undo2 size={16} /> Annulla mossa</button>
          <button className="btn" onClick={askHint} disabled={!myTurn || thinking}><Lightbulb size={16} /> Suggerimento</button>
          {!end && g.moves.length > 0 && <button className="btn" onClick={() => setG((s) => ({ ...s, resigned: true }))}><Flag size={16} /> Abbandona</button>}
        </div>

        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <span className="text-[0.85em] font-medium text-muted">Nuova partita</span>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => newGame("w")}><RotateCcw size={16} /> Con il Bianco</button>
            <button className="btn" onClick={() => newGame("b")}><RotateCcw size={16} /> Con il Nero</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
