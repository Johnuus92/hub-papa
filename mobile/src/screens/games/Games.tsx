"use client";

import GamesPage from "@/components/games/GamesPage";
import Screen from "@m/ui/Screen";

/** Giochi del giorno e classifica della settimana (stessi giochi del computer). */
export default function Games() {
  return (
    <Screen title="Giochi" large>
      <div className="web-page reused"><GamesPage /></div>
    </Screen>
  );
}
