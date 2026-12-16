"use client";

import { useSearchParams } from "next/navigation";
import { useHub } from "@/lib/store";
import PagesView from "@/components/pages/PagesView";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { Empty } from "@m/ui/kit";

/** Una pagina personale: lo stesso editor a blocchi del computer (testo, liste, tabelle). */
export default function PageDoc({ route }: { route: Route }) {
  const { state } = useHub();
  const id = route.query.id;
  const page = state.pages.list.find((p) => p.id === id);
  const current = useSearchParams().get("id");
  return (
    <Screen title={page ? `${page.icon} ${page.title || "Senza titolo"}` : "Pagina"}>
      {!page ? <Empty title="Questa pagina non esiste più" /> : current === id ? <div className="web-page reused page-doc"><PagesView /></div> : null}
    </Screen>
  );
}
