import type { Metadata } from "next";
import { Suspense } from "react";
import NotesPage from "@/components/notes/NotesPage";

export const metadata: Metadata = { title: "Note · Hub" };

export default function Page() {
  return (
    <Suspense>
      <NotesPage />
    </Suspense>
  );
}
