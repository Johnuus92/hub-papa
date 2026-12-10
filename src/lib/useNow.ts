"use client";

import { useEffect, useState } from "react";

/** Ora corrente, aggiornata ogni `ms` millisecondi (default 1 minuto). */
export function useNow(ms = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
