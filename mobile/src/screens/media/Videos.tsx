"use client";

import Screen from "@m/ui/Screen";
import type { Route } from "@m/nav/routes";

export default function Videos({ route }: { route: Route }) {
  return (
    <Screen title="Videos" large>
      <div className="px-4 text-ios-label2">In arrivo ({route.path})</div>
    </Screen>
  );
}
