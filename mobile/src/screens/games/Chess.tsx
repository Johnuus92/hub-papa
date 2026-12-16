"use client";

import ChessPage from "@/components/chess/ChessPage";
import Screen from "@m/ui/Screen";

/** Scacchi: contro il computer o con gli altri utenti dell'hub. */
export default function Chess() {
  return (
    <Screen title="Scacchi">
      <div className="web-page reused game-m"><ChessPage /></div>
    </Screen>
  );
}
