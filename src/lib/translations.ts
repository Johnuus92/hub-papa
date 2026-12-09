"use client";

import { useEffect, useState } from "react";

import { apiFetch } from "./apiFetch";

const KEY = "hub-papa:traduzioni";
const MAX = 1500;
let memory: Map<string, string> | null = null;
let available: boolean | null = null;

function load() {
  if (memory) return memory;
  try {
    memory = new Map(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
  } catch {
    memory = new Map();
  }
  return memory;
}

function save() {
  if (!memory) return;
  const entries = [...memory.entries()].slice(-MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    /* pieno */
  }
}

async function isAvailable() {
  if (available !== null) return available;
  try {
    const r = await apiFetch("/api/translate");
    available = ((await r.json()) as { available: boolean }).available;
  } catch {
    available = false;
  }
  return available;
}

/** Restituisce le traduzioni in italiano dei testi indicati (quelli non ancora tradotti restano originali). */
export function useTranslations(texts: string[]): { map: Map<string, string>; available: boolean | null } {
  const [, setTick] = useState(0);
  const [avail, setAvail] = useState<boolean | null>(available);
  const sig = texts.join("\u0001");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ok = await isAvailable();
      if (cancelled) return;
      setAvail(ok);
      if (!ok) return;
      const mem = load();
      const todo = [...new Set(sig.split("\u0001").filter((t) => t && !mem.has(t)))];
      for (let i = 0; i < todo.length; i += 50) {
        const batch = todo.slice(i, i + 50);
        try {
          const r = await apiFetch("/api/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ texts: batch }),
          });
          const d = (await r.json()) as { translations?: string[] };
          d.translations?.forEach((t, j) => mem.set(batch[j], t));
        } catch {
          break;
        }
        if (cancelled) return;
        setTick((x) => x + 1);
      }
      save();
    })();
    return () => {
      cancelled = true;
    };
  }, [sig]);

  return { map: load(), available: avail };
}
