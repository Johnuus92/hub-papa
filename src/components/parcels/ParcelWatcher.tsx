"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { alertUser } from "@/lib/moments";
import { effectiveStatus, mergeShipments, STATUS_LABEL } from "@/lib/shipments";
import { useShipments } from "./useShipments";

const KEY = "hub:pacchi-stati"; // ultima situazione avvisata: chiave della spedizione → stato

/**
 * Avvisa (in alto, con il suono e con la notifica del browser) a ogni spedizione trovata nella posta
 * e a ogni suo cambio di stato (spedito, in consegna, pronto per il ritiro, consegnato…).
 * La prima volta su un dispositivo si annota la situazione senza avvisare, per non ricevere decine di avvisi vecchi.
 */
export default function ParcelWatcher() {
  const { state } = useHub();
  const router = useRouter();
  const { shipments, checkedAt } = useShipments(true);

  useEffect(() => {
    if (!checkedAt) return; // posta non ancora letta: niente da confrontare
    const parcels = mergeShipments(state.parcels, shipments);
    let seen: Record<string, string> | null = null;
    try {
      seen = JSON.parse(localStorage.getItem(KEY) ?? "null") as Record<string, string> | null;
    } catch {
      /* niente */
    }
    const first = !seen;
    const next: Record<string, string> = { ...(seen ?? {}) };
    const news: { key: string; title: string; body: string }[] = [];
    for (const p of parcels) {
      const eff = effectiveStatus(p);
      const before = next[p.key];
      if (before === eff.status) continue;
      next[p.key] = eff.status;
      if (first || eff.old) continue; // situazione iniziale o spedizione vecchia: nessun avviso
      // lo stato l'ho cambiato io a mano (per esempio «Ritirato» dalle Notifiche): niente avviso
      if (state.parcels.edits?.[p.key]?.status === eff.status) continue;
      const who = p.merchant || p.title;
      const detail = [eff.label || STATUS_LABEL[eff.status], p.carrier].filter(Boolean).join(" · ");
      news.push(
        !before
          ? { key: `${p.key}:${eff.status}`, title: `Nuova spedizione: ${who}`, body: detail }
          : eff.status === "ritiro"
            ? { key: `${p.key}:${eff.status}`, title: `Pacco pronto per il ritiro: ${who}`, body: detail }
            : eff.status === "in-consegna"
              ? { key: `${p.key}:${eff.status}`, title: `Pacco in consegna oggi: ${who}`, body: detail }
              : { key: `${p.key}:${eff.status}`, title: `Spedizione aggiornata: ${who}`, body: detail },
      );
    }
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(next).slice(-300))));
    if (!news.length) return;
    const go = () => router.push("/spedizioni");
    if (news.length > 3) {
      // tanti cambiamenti insieme (per esempio dopo qualche giorno senza aprire l'hub): un avviso solo
      alertUser({ kind: "pacco", title: `${news.length} novità nelle spedizioni`, body: news.slice(0, 4).map((n) => n.title).join(" · "), href: "/spedizioni", tag: "pacchi-novita", onClick: go });
      return;
    }
    for (const n of news) alertUser({ kind: "pacco", title: n.title, body: n.body, href: "/spedizioni", tag: n.key, onClick: go });
  }, [shipments, checkedAt, state.parcels, router]);

  return null;
}
