"use client";

import { MatchView } from "@/components/sport/MatchPage";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";

/** Scheda partita: stessi contenuti della versione per computer (punteggio, cronaca, formazioni, statistiche…), impaginati per lo schermo del telefono. */
export default function Match({ route }: { route: Route }) {
  const raw = route.query.id ?? "";
  const l = route.query.l;
  const id = l && /^\d+$/.test(raw) ? `e:${l}:${raw}` : raw;
  return (
    <Screen title="Partita">
      <div className="reused sport-m px-3 pb-6">
        <MatchView key={id} id={id} compact />
      </div>
    </Screen>
  );
}
