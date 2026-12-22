import type { Metadata } from "next";
import HabitsPage from "@/components/habits/HabitsPage";

export const metadata: Metadata = { title: "Abitudini · Hub" };

export default function Page() {
  return <HabitsPage />;
}
