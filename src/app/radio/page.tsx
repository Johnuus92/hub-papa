import type { Metadata } from "next";
import RadioPage from "@/components/radio/RadioPage";

export const metadata: Metadata = { title: "Radio · Hub" };

export default function Page() {
  return <RadioPage />;
}
