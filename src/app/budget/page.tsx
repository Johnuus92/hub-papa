import type { Metadata } from "next";
import BudgetPage from "@/components/budget/BudgetPage";

export const metadata: Metadata = { title: "Budget familiare · Hub" };

export default function Page() {
  return <BudgetPage />;
}
