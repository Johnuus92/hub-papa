import { bestMove, type Level } from "./engine";

/** Il computer pensa in un processo a parte: la pagina resta fluida. */
self.onmessage = (e: MessageEvent<{ id: number; fen: string; level: Level }>) => {
  const { id, fen, level } = e.data;
  let san: string | null = null;
  try {
    san = bestMove(fen, level);
  } catch {
    san = null;
  }
  (self as unknown as Worker).postMessage({ id, san });
};
