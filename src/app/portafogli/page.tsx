import type { Metadata } from "next";
import PortfoliosPage from "@/components/portfolio/PortfoliosPage";

export const metadata: Metadata = { title: "Portafogli · Hub" };

export default function Page() {
  return <PortfoliosPage />;
}
