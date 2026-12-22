"use client";

import HabitsPage from "@/components/habits/HabitsPage";
import Screen from "@m/ui/Screen";

/** Abitudini: la stessa sezione del sito, dentro una schermata iOS. */
export default function Habits() {
  return (
    <Screen title="Abitudini" large>
      <div className="web-page reused"><HabitsPage /></div>
    </Screen>
  );
}
