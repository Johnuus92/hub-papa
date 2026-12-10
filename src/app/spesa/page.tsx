import { Suspense } from "react";
import ShoppingPage from "@/components/shopping/ShoppingPage";

export const metadata = { title: "Lista della spesa · Hub personale" };

export default function Page() {
  return (
    <Suspense>
      <ShoppingPage />
    </Suspense>
  );
}
