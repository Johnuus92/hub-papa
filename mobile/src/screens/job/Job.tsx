"use client";

import { Settings } from "lucide-react";
import LeavePage from "@/components/job/LeavePage";
import Screen from "@m/ui/Screen";
import { BarButton } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";

/** Ferie e permessi: saldo dell'anno, calendario del mese da toccare, inserimento rapido (stesse funzioni del computer). */
export default function Job() {
  const nav = useNav();
  return (
    <Screen title="Ferie e permessi" large right={<BarButton icon={Settings} label="Orario di lavoro" onPress={() => nav.push("/impostazioni/sezione?s=lavoro")} />}>
      <div className="web-page reused"><LeavePage /></div>
    </Screen>
  );
}
