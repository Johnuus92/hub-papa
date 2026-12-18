"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { alertUser } from "@/lib/moments";
import { useProfiles, personName } from "@/lib/people";
import { isShoppingOpen, spesaNews } from "@/lib/shopping/news";

interface Item { id: string; text: string; qty: string; added_by: string; added_uid: string | null; bring_uuid?: string | null; changed_uid?: string | null; change_kind?: "preso" | "rimesso" | "modificato" | null }
type Change = { kind: "aggiunto" | "preso" | "rimesso" | "modificato"; who: string; label: string; id: string };

const VERB: Record<Change["kind"], [string, string]> = {
  aggiunto: ["ha aggiunto", "articoli aggiunti"],
  preso: ["ha preso", "articoli presi"],
  rimesso: ["ha rimesso in lista", "articoli rimessi in lista"],
  modificato: ["ha modificato", "articoli modificati"],
};

/**
 * Avvisa quando qualcun altro cambia una lista della spesa condivisa (in tempo reale):
 * articoli aggiunti, presi, rimessi o modificati. Accende anche il pallino nel menu finché non si apre la lista.
 */
export default function ShoppingWatcher() {
  const { session, state } = useHub();
  const uid = session?.user.id;
  // lista aperta su un altro dispositivo: il pallino si spegne anche qui
  const seenAt = state.shopping.seenAt ?? 0;
  useEffect(() => {
    if (seenAt) spesaNews.seenElsewhere(seenAt);
  }, [seenAt]);
  const router = useRouter();
  const { profiles } = useProfiles(true);
  const names = useRef(profiles);
  useEffect(() => {
    names.current = profiles;
  }, [profiles]);
  const pending = useRef<Change[]>([]);
  const timer = useRef(0);

  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const flush = () => {
      const list = pending.current;
      pending.current = [];
      if (!list.length) return;
      spesaNews.add(list.length);
      const who = [...new Set(list.map((c) => c.who))];
      const kinds = [...new Set(list.map((c) => c.kind))];
      const title =
        list.length === 1
          ? `Spesa: ${list[0].who} ${VERB[list[0].kind][0]} ${list[0].label}`
          : kinds.length === 1
            ? `Spesa: ${who.join(" e ")} · ${list.length} ${VERB[kinds[0]][1]}`
            : `Spesa: ${who.join(" e ")} ha${who.length > 1 ? "nno" : ""} aggiornato la lista`;
      alertUser({
        kind: "info",
        title,
        body: list.length > 1 ? list.slice(0, 6).map((c) => (kinds.length > 1 ? `${c.label} (${c.kind})` : c.label)).join(", ") : undefined,
        href: "/spesa",
        tag: `ls:${list[0].id}:${list[0].kind}`,
        onClick: () => router.push("/spesa"),
      });
    };
    const push = (c: Change) => {
      // con la lista aperta davanti le novità si vedono già
      if (isShoppingOpen()) return;
      pending.current = [...pending.current.filter((x) => !(x.id === c.id && x.kind === c.kind)), c];
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 2500); // più cambiamenti di fila: un avviso solo
    };
    const label = (it: Item) => (it.qty ? `${it.text} (${it.qty})` : it.text);
    const ch = client
      .channel("spesa-avvisi")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "hub_list_items" }, (p) => {
        const it = p.new as Item;
        // le mie aggiunte e quelle importate da Bring non si annunciano
        if (!it.added_uid || it.added_uid === uid || it.bring_uuid) return;
        push({ kind: "aggiunto", who: it.added_by || personName(names.current, it.added_uid), label: label(it), id: it.id });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "hub_list_items" }, (p) => {
        const it = p.new as Item;
        if (!it.changed_uid || it.changed_uid === uid || !it.change_kind) return;
        push({ kind: it.change_kind, who: personName(names.current, it.changed_uid), label: label(it), id: it.id });
      })
      .subscribe();
    return () => {
      window.clearTimeout(timer.current);
      void client.removeChannel(ch);
    };
  }, [uid, router]);

  return null;
}
