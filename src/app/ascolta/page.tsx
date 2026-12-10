import type { Metadata } from "next";
import ListenPage from "@/components/media/ListenPage";

export const metadata: Metadata = { title: "Podcast e audiolibri · Hub" };

export default function Page() {
  return <ListenPage />;
}
