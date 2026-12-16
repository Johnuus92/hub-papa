"use client";

import StadiumView from "@/components/sport/stadium/StadiumView";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";

/** Stadio: modello 3D e vista sulla mappa (stessi contenuti del computer). */
export default function Stadium({ route }: { route: Route }) {
  return (
    <Screen title={route.query.n || "Stadio"}>
      <div className="reused sport-m px-3 pb-6">
        <StadiumView />
      </div>
    </Screen>
  );
}
