import type { Metadata } from "next";
import { Suspense } from "react";
import ArticleReader from "@/components/news/ArticleReader";

export const metadata: Metadata = { title: "Leggi · Hub" };

export default function Page() {
  return (
    <Suspense fallback={<div className="card text-muted">Carico…</div>}>
      <ArticleReader />
    </Suspense>
  );
}
