import type { Metadata } from "next";
import LeavePage from "@/components/job/LeavePage";

export const metadata: Metadata = { title: "Ferie e permessi · Hub" };

export default function Page() {
  return <LeavePage />;
}
