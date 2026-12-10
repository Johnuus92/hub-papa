import { Suspense } from "react";
import ChatPage from "@/components/chat/ChatPage";

export const metadata = { title: "Chat · Hub personale" };

export default function Page() {
  return (
    <Suspense>
      <ChatPage />
    </Suspense>
  );
}
