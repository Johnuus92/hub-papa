import { Suspense } from "react";
import type { Metadata } from "next";
import SportPage from "@/components/sport/SportPage";

export const metadata: Metadata = { title: "Sport · Hub" };

export default function Page() {
  return (
    <Suspense>
      <SportPage />
    </Suspense>
  );
}
