"use client";

import InsightsPage from "@/components/insights/InsightsPage";
import Screen from "@m/ui/Screen";

/** Andamento: com'è andata la settimana, le ore migliori e la costanza. */
export default function Insights() {
  return (
    <Screen title="Andamento" large>
      <div className="web-page reused"><InsightsPage /></div>
    </Screen>
  );
}
