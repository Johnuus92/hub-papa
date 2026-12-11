import { Suspense } from "react";
import type { Metadata } from "next";
import MatchPage from "@/components/sport/MatchPage";

export const metadata: Metadata = { title: "Partita · Sport · Hub" };

export default function Page() {
  return (
    <Suspense>
      <MatchPage />
    </Suspense>
  );
}
