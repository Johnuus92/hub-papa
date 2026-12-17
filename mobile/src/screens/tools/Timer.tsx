"use client";

import { useEffect } from "react";
import TimerOverlay from "@/components/timer/TimerOverlay";
import Screen from "@m/ui/Screen";

/** Timer, pomodoro e cronometro: lo stesso pannello del computer, a tutta schermata. Continua anche cambiando sezione. */
export default function Timer() {
  useEffect(() => {
    const t = setTimeout(() => window.dispatchEvent(new Event("hub:timer-open")), 0);
    return () => clearTimeout(t);
  }, []);
  return (
    <Screen title="Timer">
      <div className="timer-m px-3 pb-6">
        <TimerOverlay />
        <p className="px-5 pt-3 text-center t-foot text-ios-label2">Il tempo continua anche se chiudi questa schermata: al termine arriva un avviso.</p>
      </div>
    </Screen>
  );
}
