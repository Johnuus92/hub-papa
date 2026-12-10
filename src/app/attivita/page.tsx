import type { Metadata } from "next";
import { Suspense } from "react";
import TasksPage from "@/components/tasks/TasksPage";

export const metadata: Metadata = { title: "Attività · Hub" };

export default function Page() {
  return (
    <Suspense>
      <TasksPage />
    </Suspense>
  );
}
