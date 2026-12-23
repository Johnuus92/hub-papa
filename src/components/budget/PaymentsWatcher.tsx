"use client";

import { useEffect, useRef } from "react";
import { useHub } from "@/lib/store";
import { settleAuto } from "@/lib/payments";

/** Registra nel budget gli abbonamenti con addebito automatico, il giorno dopo l'addebito. */
export default function PaymentsWatcher() {
  const { state, update } = useHub();
  const ref = useRef(state);
  useEffect(() => {
    ref.current = state;
  }, [state]);
  useEffect(() => {
    const check = () => {
      if (settleAuto(ref.current) !== ref.current) update((s) => settleAuto(s));
    };
    const first = setTimeout(check, 4000);
    const t = setInterval(check, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [update]);
  return null;
}
