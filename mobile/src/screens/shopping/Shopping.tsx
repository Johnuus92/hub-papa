"use client";

import Screen from "@m/ui/Screen";
import type { Route } from "@m/nav/routes";

export default function Shopping({ route }: { route: Route }) {
  return (
    <Screen title="Shopping" large>
      <div className="px-4 text-ios-label2">In arrivo ({route.path})</div>
    </Screen>
  );
}
