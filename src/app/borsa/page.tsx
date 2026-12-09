import type { Metadata } from "next";
import BorsaPage from "@/components/markets/BorsaPage";

export const metadata: Metadata = { title: "Borsa · Hub" };

export default function Page() {
  return <BorsaPage />;
}
