import type { Metadata } from "next";
import VideoPage from "@/components/media/VideoPage";

export const metadata: Metadata = { title: "Video · Hub" };

export default function Page() {
  return <VideoPage />;
}
