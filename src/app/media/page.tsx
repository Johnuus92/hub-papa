import type { Metadata } from "next";
import MediaPage from "@/components/media/MediaPage";

export const metadata: Metadata = { title: "Video e podcast · Hub" };

export default function Page() {
  return <MediaPage />;
}
