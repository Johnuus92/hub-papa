"use client";

import { useCallback, useEffect, useState } from "react";
import { Chess } from "chess.js";
import { supabase } from "@/lib/supabase";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export type GameStatus = "invito" | "in-corso" | "finita" | "rifiutata";
export interface OnlineGame {
  id: string;
  white: string;
  black: string;
  created_by: string;
  status: GameStatus;
  fen: string;
  moves: string[];
  result: string | null;
  reason: string | null;
  draw_offer: string | null;
  updated_at: string;
  created_at: string;
}

export const myColor = (g: OnlineGame, uid: string): "w" | "b" => (g.white === uid ? "w" : "b");
export const opponentOf = (g: OnlineGame, uid: string) => (g.white === uid ? g.black : g.white);
export const turnOf = (fen: string) => (fen.split(" ")[1] === "b" ? "b" : "w");
export const isMyTurn = (g: OnlineGame, uid: string) => g.status === "in-corso" && turnOf(g.fen) === myColor(g, uid);

/** Esito della posizione, se la partita è finita sulla scacchiera. */
export function outcome(chess: Chess): { result: string; reason: string } | null {
  if (chess.isCheckmate()) return { result: chess.turn() === "w" ? "0-1" : "1-0", reason: "scacco matto" };
  if (chess.isStalemate()) return { result: "½-½", reason: "stallo" };
  if (chess.isInsufficientMaterial()) return { result: "½-½", reason: "pezzi insufficienti" };
  if (chess.isThreefoldRepetition()) return { result: "½-½", reason: "tripla ripetizione" };
  if (chess.isDraw()) return { result: "½-½", reason: "regola delle 50 mosse" };
  return null;
}

/** Rifà la partita dalle mosse salvate (serve per la ripetizione e per l'elenco mosse). */
export function replay(moves: string[]): Chess {
  const c = new Chess();
  for (const m of moves) {
    try {
      c.move(m);
    } catch {
      break;
    }
  }
  return c;
}

const COLS = "id,white,black,created_by,status,fen,moves,result,reason,draw_offer,updated_at,created_at";

/** Le partite online dell'utente, aggiornate in tempo reale. */
export function useOnlineGames(uid: string | undefined) {
  const [games, setGames] = useState<OnlineGame[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!supabase || !uid) return;
    const { data, error } = await supabase
      .from("chess_games")
      .select(COLS)
      .or(`white.eq.${uid},black.eq.${uid}`)
      .order("updated_at", { ascending: false })
      .limit(40);
    if (error) setError("Le partite online non sono disponibili: manca la tabella chess_games su Supabase.");
    else {
      setError("");
      setGames((data ?? []) as OnlineGame[]);
    }
    setLoaded(true);
  }, [uid]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primo caricamento dal database
    void reload();
    const client = supabase;
    if (!client || !uid) return;
    const ch = client
      .channel(`scacchi-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chess_games" }, (p) => {
        if (p.eventType === "DELETE") {
          const id = (p.old as Partial<OnlineGame>).id;
          setGames((gs) => gs.filter((g) => g.id !== id));
          return;
        }
        const g = p.new as OnlineGame;
        if (g.white !== uid && g.black !== uid) return;
        setGames((gs) => [g, ...gs.filter((x) => x.id !== g.id)].sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
      })
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [uid, reload]);

  return { games, error, loaded, reload, setGames };
}

const now = () => new Date().toISOString();

async function patch(id: string, values: Partial<OnlineGame>, expectFen?: string) {
  if (!supabase) return null;
  let q = supabase.from("chess_games").update({ ...values, updated_at: now() }).eq("id", id);
  if (expectFen) q = q.eq("fen", expectFen); // evita di sovrascrivere una mossa arrivata nel frattempo
  const { data, error } = await q.select(COLS);
  if (error) throw new Error(error.message);
  return ((data ?? [])[0] as OnlineGame | undefined) ?? null;
}

export async function invite(uid: string, opponent: string, color: "w" | "b" | "caso") {
  if (!supabase) throw new Error("Serve l'accesso all'hub");
  const mine = color === "caso" ? (Math.random() < 0.5 ? "w" : "b") : color;
  const { data, error } = await supabase
    .from("chess_games")
    .insert({ white: mine === "w" ? uid : opponent, black: mine === "w" ? opponent : uid, created_by: uid })
    .select(COLS)
    .single();
  if (error) throw new Error(error.message);
  return data as OnlineGame;
}

export const accept = (g: OnlineGame) => patch(g.id, { status: "in-corso" });
export const refuse = (g: OnlineGame) => patch(g.id, { status: "rifiutata" });
export const remove = async (g: OnlineGame) => {
  if (supabase) await supabase.from("chess_games").delete().eq("id", g.id);
};

/** Gioca una mossa (già controllata sulla scacchiera). Restituisce null se l'avversario ha mosso nel frattempo. */
export async function playMove(g: OnlineGame, san: string) {
  const c = replay(g.moves);
  if (c.fen() !== g.fen) c.load(g.fen);
  const m = c.move(san);
  const end = outcome(c);
  return patch(
    g.id,
    {
      fen: c.fen(),
      moves: [...g.moves, m.san],
      draw_offer: null,
      ...(end ? { status: "finita" as const, result: end.result, reason: end.reason } : {}),
    },
    g.fen,
  );
}

export const resign = (g: OnlineGame, uid: string) => patch(g.id, { status: "finita", result: myColor(g, uid) === "w" ? "0-1" : "1-0", reason: "abbandono" });
export const offerDraw = (g: OnlineGame, uid: string) => patch(g.id, { draw_offer: uid });
export const answerDraw = (g: OnlineGame, yes: boolean) =>
  patch(g.id, yes ? { status: "finita", result: "½-½", reason: "patta d'accordo", draw_offer: null } : { draw_offer: null });

/** Frase con l'esito, dal punto di vista di chi guarda. */
export function resultText(result: string | null, reason: string | null, me: "w" | "b" | null) {
  if (!result) return "";
  const why = reason ? ` (${reason})` : "";
  if (result === "½-½") return `Patta${why}`;
  const winner = result === "1-0" ? "w" : "b";
  if (!me) return `${winner === "w" ? "Vince il Bianco" : "Vince il Nero"}${why}`;
  return `${winner === me ? "Hai vinto" : "Hai perso"}${why}`;
}
