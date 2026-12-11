import type { Metadata } from "next";
import ListenPage from "@/components/media/ListenPage";

export const metadata: Metadata = { title: "Audio · Hub" };

export default function Page() {
  return <ListenPage />;
}
