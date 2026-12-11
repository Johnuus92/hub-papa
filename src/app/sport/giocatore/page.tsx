import { Suspense } from "react";
import type { Metadata } from "next";
import { PlayerView } from "@/components/sport/hub/EntityPages";

export const metadata: Metadata = { title: "Sport · Hub" };

export default function Page() {
  return (
    <Suspense>
      <PlayerView />
    </Suspense>
  );
}
