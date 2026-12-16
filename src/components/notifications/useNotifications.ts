"use client";

import { useMemo } from "react";
import { useHub } from "@/lib/store";
import { agenda, collapseRepeats, isDue, iso, type AgendaItem } from "@/lib/agenda";
import { isNew, useMedia } from "@/components/media/useMedia";
import { useNow } from "@/lib/useNow";
import { effectiveStatus, mergeShipments, type Shipment } from "@/lib/shipments";
import { useShipments } from "@/components/parcels/useShipments";

export interface MediaNews {
  key: string;
  title: string;
  who: string;
  date: string | null;
  kind: "video" | "podcast";
}

/** Raccoglie scadenze, cedole, promemoria e novità media in un unico elenco. */
export function useNotifications() {
  const { state } = useHub();
  const { videos, episodes } = useMedia();
  const { shipments } = useShipments(false);
  const now = useNow();

  const items = useMemo(() => agenda(state, new Date(now - 30 * 86400000), new Date(now + 90 * 86400000)), [state, now]);

  const today = iso(new Date(now));
  const week = iso(new Date(now + 7 * 86400000));
  const dismissed = useMemo(() => new Set(state.notifications.dismissed), [state.notifications.dismissed]);
  const visible = items.filter(
    (i) =>
      !dismissed.has(i.key) &&
      !((i.holiday || i.sport) && i.date < today) &&
      !(i.date < today && (i.done || i.source === "cedola" || i.source === "budget")) &&
      // scadenze generali: discrete, solo nel periodo di avviso
      !(i.discreet && (i.done || !isDue(i, new Date(now)))),
  );

  const groups = collapseRepeats<{ title: string; items: AgendaItem[] }>([
    { title: "Scaduti", items: visible.filter((i) => i.date < today && !i.done) },
    { title: "Oggi", items: visible.filter((i) => i.date === today) },
    { title: "Prossimi 7 giorni", items: visible.filter((i) => i.date > today && i.date <= week) },
    { title: "Più avanti", items: visible.filter((i) => i.date > week) },
  ]);

  const since = state.media.lastVisit;
  const media: MediaNews[] = [
    ...videos.filter((v) => isNew(v.date, since)).map((v) => ({ key: `v:${v.id}`, title: v.title, who: v.channel.title, date: v.date, kind: "video" as const })),
    ...episodes.filter((e) => isNew(e.date, since)).map((e) => ({ key: `p:${e.podcast.id}:${e.id}`, title: e.title, who: e.podcast.title, date: e.date, kind: "podcast" as const })),
  ]
    .filter((m) => !dismissed.has(m.key))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

  // pacchi pronti per il ritiro o in consegna oggi (dalla posta)
  const parcels: (Shipment & { nKey: string; label: string; ritiro: boolean })[] = mergeShipments(state.parcels, shipments)
    .map((p) => ({ p, e: effectiveStatus(p, new Date(now)) }))
    .filter(({ e }) => e.status === "ritiro" || e.status === "in-consegna")
    .map(({ p, e }) => ({ ...p, nKey: `pk:${p.key}:${e.status}`, label: e.label, ritiro: e.status === "ritiro" }))
    .filter((p) => !dismissed.has(p.nKey));

  const attention = visible.filter((i) => isDue(i, new Date(now)) && !i.done);
  return { groups, media, parcels, count: attention.length + media.length + parcels.length, attention };
}
