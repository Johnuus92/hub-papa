"use client";

import Screen from "@m/ui/Screen";
import type { Route } from "@m/nav/routes";

export default function TaskDetail({ route }: { route: Route }) {
  return (
    <Screen title="TaskDetail" large>
      <div className="px-4 text-ios-label2">In arrivo ({route.path})</div>
    </Screen>
  );
}
