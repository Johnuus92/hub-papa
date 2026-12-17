"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { alertUser } from "@/lib/moments";

interface NewItem { id: string; text: string; qty: string; added_by: string; added_uid: string | null; bring_uuid?: string | null }

/** Avvisa quando qualcun altro aggiunge qualcosa a una lista della spesa condivisa (in tempo reale). */
export default function ShoppingWatcher() {
  const { session } = useHub();
  const uid = session?.user.id;
  const router = useRouter();
  const pending = useRef<NewItem[]>([]);
  const timer = useRef(0);

  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const flush = () => {
      const items = pending.current;
      pending.current = [];
      if (!items.length) return;
      const who = items[0].added_by || "Qualcuno";
      const what = items.map((i) => (i.qty ? `${i.text} (${i.qty})` : i.text));
      alertUser({
        kind: "info",
        title: `Spesa: ${who} ha aggiunto ${what.length === 1 ? what[0] : `${what.length} articoli`}`,
        body: what.length > 1 ? what.slice(0, 6).join(", ") : undefined,
        href: "/spesa",
        tag: `ls:${items[0].id}`,
        onClick: () => router.push("/spesa"),
      });
    };
    const ch = client
      .channel("spesa-avvisi")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "hub_list_items" }, (p) => {
        const it = p.new as NewItem;
        // le mie aggiunte e quelle importate da Bring! non si annunciano
        if (!it.added_uid || it.added_uid === uid || it.bring_uuid) return;
        pending.current.push(it);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, 2500); // più articoli di fila: un avviso solo
      })
      .subscribe();
    return () => {
      window.clearTimeout(timer.current);
      void client.removeChannel(ch);
    };
  }, [uid, router]);

  return null;
}
