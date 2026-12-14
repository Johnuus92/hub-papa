"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { unreadStore, type ChatMessage } from "@/lib/chat";
import { displayName } from "@/lib/games/useGame";

/** Tiene aggiornato il profilo pubblico e conta i messaggi non letti della chat interna, in tempo reale. */
export default function ChatWatcher() {
  const { state, ready, session } = useHub();
  const pathname = usePathname();
  const uid = session?.user.id;
  const name = displayName(state, session?.user.user_metadata);
  const avatar = state.settings.avatar || ((session?.user.user_metadata?.avatar_url as string | undefined) ?? null);

  useEffect(() => {
    if (!supabase || !uid || !ready) return;
    // le richieste di supabase-js partono solo con then/await
    void supabase
      .from("hub_profiles")
      .upsert({ user_id: uid, name, avatar_url: avatar, updated_at: new Date().toISOString() })
      .then(({ error }) => error && console.warn("Profilo non salvato:", error.message));
  }, [uid, ready, name, avatar]);

  // conteggio iniziale dei non letti
  const lastRead = state.chat.lastRead;
  useEffect(() => {
    if (!supabase || !uid || !ready) return;
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    supabase
      .from("chat_messages")
      .select("room,created_at,user_id")
      .neq("user_id", uid)
      .gt("created_at", since)
      .order("created_at", { ascending: false })
      .limit(300)
      .then(({ data }) => {
        const counts: Record<string, number> = {};
        for (const m of (data ?? []) as Pick<ChatMessage, "room" | "created_at">[]) {
          if (!lastRead[m.room] || m.created_at > lastRead[m.room]) counts[m.room] = (counts[m.room] ?? 0) + 1;
        }
        unreadStore.set(counts);
      });
    // solo all'avvio: poi ci pensa il tempo reale
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, ready]);

  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const ch = client
      .channel("chat-avvisi")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (p) => {
        const m = p.new as ChatMessage;
        if (m.user_id === uid) return;
        if (pathname === "/chat") return; // la pagina Chat gestisce da sé i non letti
        unreadStore.add(m.room);
      })
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [uid, pathname]);

  return null;
}
