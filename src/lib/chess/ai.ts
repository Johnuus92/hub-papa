"use client";

import type { Level } from "./engine";

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (san: string | null) => void>();

/** Chiede al computer la sua mossa (in un Web Worker; se non c'è, nella pagina). */
export async function computerMove(fen: string, level: Level): Promise<string | null> {
  if (typeof Worker !== "undefined") {
    try {
      worker ??= (() => {
        const w = new Worker(new URL("./engine.worker.ts", import.meta.url));
        w.onmessage = (e: MessageEvent<{ id: number; san: string | null }>) => {
          waiting.get(e.data.id)?.(e.data.san);
          waiting.delete(e.data.id);
        };
        return w;
      })();
      const id = ++seq;
      return await new Promise((ok) => {
        waiting.set(id, ok);
        worker!.postMessage({ id, fen, level });
      });
    } catch {
      /* si ripiega sotto */
    }
  }
  const { bestMove } = await import("./engine");
  return bestMove(fen, level);
}
