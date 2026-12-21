"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { alertUser, setAlertSound } from "@/lib/moments";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { GROUP_ROOM, unreadStore, type ChatMessage } from "@/lib/chat";
import { displayName } from "@/lib/games/useGame";
import { usePresenceHost } from "@/lib/presence";
import { isQuietCallMessage } from "@/lib/calls";

/** Tiene aggiornato il profilo pubblico e conta i messaggi non letti della chat interna, in tempo reale. */
export default function ChatWatcher() {
  const { state, ready, session } = useHub();
  const pathname = usePathname();
  const router = useRouter();
  const manual = state.settings.presence ?? "auto";
  const mute = state.settings.chatSound === false;
  const dnd = manual === "dnd";
  const ctx = useRef({ pathname, mute, dnd });
  useEffect(() => {
    ctx.current = { pathname, mute, dnd };
  }, [pathname, mute, dnd]);
  const uid = session?.user.id;
  const name = displayName(state, session?.user.user_metadata);
  const avatar = state.settings.avatar || ((session?.user.user_metadata?.avatar_url as string | undefined) ?? null);
  usePresenceHost(ready ? uid : undefined, manual);
  // ogni avviso dell'hub suona, tranne con il suono spento o in «Non disturbare»
  const alertSoundOn = state.settings.alertSound !== false && !dnd;
  useEffect(() => setAlertSound(alertSoundOn), [alertSoundOn]);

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
  // si ricontano anche quando i messaggi vengono letti su un altro dispositivo (lastRead sincronizzato)
  const readKey = JSON.stringify(lastRead);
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
    // all'avvio e quando cambiano i messaggi letti: per i nuovi messaggi ci pensa il tempo reale
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, ready, readKey]);

  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const ch = client
      .channel("chat-avvisi")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (p) => {
        const m = p.new as ChatMessage;
        if (m.user_id === uid) return;
        if (m.room !== GROUP_ROOM && !m.room.split(":").includes(uid)) return; // conversazione privata di altri
        const onChat = ctx.current.pathname === "/chat";
        if (!onChat) unreadStore.add(m.room); // la pagina Chat gestisce da sé i non letti
        // con la chat aperta e in primo piano il messaggio si vede già: niente avviso
        if (onChat && document.visibilityState === "visible" && document.hasFocus()) return;
        if (ctx.current.dnd || isQuietCallMessage(m.body)) return; // «Non disturbare»: restano solo i non letti, niente avvisi né suoni
        const href = `/chat?stanza=${encodeURIComponent(m.room)}`;
        const text = m.body.length > 120 ? `${m.body.slice(0, 117)}…` : m.body;
        alertUser({
          kind: "chat",
          title: m.room === GROUP_ROOM ? `${m.name || "Qualcuno"} nella chat di gruppo` : `${m.name || "Qualcuno"} ti ha scritto`,
          body: text,
          href,
          tag: `chat:${m.id}`,
          onClick: () => router.push(href),
          silent: ctx.current.mute,
        });
      })
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [uid, router]);

  return null;
}
