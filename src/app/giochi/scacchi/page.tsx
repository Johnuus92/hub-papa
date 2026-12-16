import { Suspense } from "react";
import ChessPage from "@/components/chess/ChessPage";

export const metadata = { title: "Scacchi · Hub personale" };

export default function Page() {
  return (
    <Suspense>
      <ChessPage />
    </Suspense>
  );
}
