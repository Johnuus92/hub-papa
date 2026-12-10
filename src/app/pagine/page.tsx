import type { Metadata } from "next";
import { Suspense } from "react";
import PagesView from "@/components/pages/PagesView";

export const metadata: Metadata = { title: "Le mie pagine · Hub" };

export default function Page() {
  return (
    <Suspense fallback={<div className="page" />}>
      <PagesView />
    </Suspense>
  );
}
