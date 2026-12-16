"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { alertUser } from "@/lib/moments";
import { effectiveStatus, mergeShipments } from "@/lib/shipments";
import { useShipments } from "./useShipments";

const KEY = "hub:pacchi-avvisati";

/** Avvisa (in alto e con la notifica del browser) quando un pacco è pronto per il ritiro o in consegna oggi. */
export default function ParcelWatcher() {
  const { state } = useHub();
  const router = useRouter();
  const { shipments } = useShipments(true);

  useEffect(() => {
    const parcels = mergeShipments(state.parcels, shipments);
    let told: string[] = [];
    try {
      told = JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[];
    } catch {
      /* niente */
    }
    const fresh: string[] = [];
    for (const p of parcels) {
      const st = effectiveStatus(p).status;
      if (st !== "ritiro" && st !== "in-consegna") continue;
      const k = `${p.key}:${st}`;
      if (told.includes(k) || fresh.includes(k)) continue;
      fresh.push(k);
      const who = [p.merchant, p.carrier].filter(Boolean).join(" · ");
      alertUser({
        kind: "pacco",
        title: st === "ritiro" ? "Pacco pronto per il ritiro" : "Pacco in consegna oggi",
        body: who || p.title,
        href: "/spedizioni",
        tag: k,
        onClick: () => router.push("/spedizioni"),
      });
    }
    if (fresh.length) localStorage.setItem(KEY, JSON.stringify([...told, ...fresh].slice(-200)));
  }, [shipments, state.parcels, router]);

  return null;
}
