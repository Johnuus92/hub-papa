"use client";

import SportSettings from "@/components/sport/SportSettings";
import Screen from "@m/ui/Screen";

/** Impostazioni dello sport: fonti, squadre seguite, canali TV, avvisi (le stesse del computer). */
export default function Settings() {
  return (
    <Screen title="Impostazioni sport">
      <div className="reused px-3 pb-6"><SportSettings /></div>
    </Screen>
  );
}
