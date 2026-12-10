import type { Metadata } from "next";
import { Suspense } from "react";
import CalendarPage from "@/components/calendar/CalendarPage";

export const metadata: Metadata = { title: "Calendario · Hub" };

export default function Page() {
  return (
    <Suspense>
      <CalendarPage />
    </Suspense>
  );
}
