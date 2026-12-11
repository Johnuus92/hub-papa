import { Suspense } from "react";
import type { Metadata } from "next";
import StadiumView from "@/components/sport/stadium/StadiumView";

export const metadata: Metadata = { title: "Stadio · Sport · Hub" };

export default function Page() {
  return (
    <Suspense>
      <StadiumView />
    </Suspense>
  );
}
