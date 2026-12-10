import type { Metadata } from "next";
import CalendarPage from "@/components/calendar/CalendarPage";

export const metadata: Metadata = { title: "Calendario · Hub" };

export default function Page() {
  return <CalendarPage />;
}
