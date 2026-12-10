import type { Metadata } from "next";
import MailPage from "@/components/mail/MailPage";

export const metadata: Metadata = { title: "Posta · Hub" };

export default function Page() {
  return <MailPage />;
}
