"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Phone, Trash2, Video } from "lucide-react";
import { startCall } from "@/lib/calls";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { dmPeer, GROUP_ROOM, unreadStore, type ChatMessage } from "@/lib/chat";
import { statusOf, statusText, usePresence } from "@/lib/presence";
import StatusDot from "@/components/people/StatusDot";
import { displayName } from "@/lib/games/useGame";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { contextMenu, toast } from "@m/ui/overlays";
import { BarButton, useLongPress } from "@m/ui/kit";

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date(t.getTime() - 864e5);
  if (d.toDateString() === t.toDateString()) return "Oggi";
  if (d.toDateString() === y.toDateString()) return "Ieri";
  return d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
};

/** Conversazione come Messaggi: bolle, giorni, campo in basso; tieni premuto un tuo messaggio per eliminarlo. */
export default function Room({ route }: { route: Route }) {
  const room = route.query.r ?? GROUP_ROOM;
  const title = route.query.t ?? "Chat";
  const { state, session, update } = useHub();
  const uid = session?.user.id ?? "";
  const name = displayName(state, session?.user.user_metadata);
  const presence = usePresence();
  const status = room === GROUP_ROOM ? (presence.online.size > 1 ? `${presence.online.size - 1} online oltre a te` : "") : statusText(dmPeer(room, uid), presence);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let alive = true;
    client.from("chat_messages").select("*").eq("room", room).order("created_at", { ascending: false }).limit(200)
      .then(({ data, error }) => { if (!alive) return; if (error) setErr("Chat non disponibile."); else setMsgs(((data ?? []) as ChatMessage[]).reverse()); });
    const ch = client.channel(`m-stanza-${room}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter: `room=eq.${room}` }, (p) => { const m = p.new as ChatMessage; setMsgs((l) => (l.some((x) => x.id === m.id) ? l : [...l, m])); })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_messages" }, (p) => { const id = (p.old as { id?: number }).id; setMsgs((l) => l.filter((x) => x.id !== id)); })
      .subscribe();
    return () => { alive = false; void client.removeChannel(ch); };
  }, [room]);
  const last = msgs[msgs.length - 1]?.created_at;
  useEffect(() => {
    unreadStore.clear(room);
    if (last) update((s) => (s.chat.lastRead[room] === last ? s : { ...s, chat: { ...s.chat, lastRead: { ...s.chat.lastRead, [room]: last } } }));
  }, [last, room, update]);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);
  async function send() {
    const body = text.trim();
    if (!body || !supabase) return;
    setText("");
    const { data, error } = await supabase.from("chat_messages").insert({ room, user_id: uid, name, body: body.slice(0, 2000) }).select().single();
    if (error) { setErr("Messaggio non inviato: " + error.message); setText(body); }
    else setMsgs((l) => (l.some((x) => x.id === (data as ChatMessage).id) ? l : [...l, data as ChatMessage]));
  }
  async function remove(id: number) {
    await supabase?.from("chat_messages").delete().eq("id", id);
    setMsgs((l) => l.filter((x) => x.id !== id));
  }
  const grouped = useMemo(() => msgs.map((m, i) => ({ m, newDay: i === 0 || m.created_at.slice(0, 10) !== msgs[i - 1].created_at.slice(0, 10), same: i > 0 && msgs[i - 1].user_id === m.user_id, lastOf: i === msgs.length - 1 || msgs[i + 1].user_id !== m.user_id })), [msgs]);

  return (
    <Screen
      title={title}
      fixed
      right={
        room !== GROUP_ROOM ? (
          <span className="flex">
            <BarButton icon={Phone} label="Chiamata vocale" onPress={() => void startCall(dmPeer(room, uid), title, false).catch((e: Error) => toast(e.message))} />
            <BarButton icon={Video} label="Videochiamata" onPress={() => void startCall(dmPeer(room, uid), title, true).catch((e: Error) => toast(e.message))} />
          </span>
        ) : undefined
      }
    >
      <div className="flex h-full flex-col" style={{ marginBottom: "-1.5rem" }}>
        {status && (
          <p className="flex items-center justify-center gap-1.5 border-b-[0.5px] border-ios-sep py-1 t-cap text-ios-label2">
            {room !== GROUP_ROOM && <StatusDot status={statusOf(dmPeer(room, uid), presence)} size={10} ring="transparent" />}
            {status}
          </p>
        )}
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
          {err && <p className="text-center t-sub text-ios-red">{err}</p>}
          {!msgs.length && !err && <p className="mt-10 text-center t-sub text-ios-label2">Nessun messaggio. Scrivi tu il primo!</p>}
          {grouped.map(({ m, newDay, same, lastOf }) => {
            const mine = m.user_id === uid;
            return (
              <div key={m.id}>
                {newDay && <p className="my-3 text-center t-cap font-medium text-ios-label2">{dayLabel(m.created_at)} {new Date(m.created_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</p>}
                {!mine && room === GROUP_ROOM && (!same || newDay) && <p className="ml-3 mt-2 t-cap text-ios-label2">{m.name}</p>}
                <div className={`flex ${mine ? "justify-end" : "justify-start"} ${same && !newDay ? "mt-0.5" : "mt-1.5"}`}>
                  <Bubble mine={mine} lastOf={lastOf} text={m.body} onDelete={() => remove(m.id)} />
                </div>
              </div>
            );
          })}
        </div>
        <form className="flex items-end gap-2 border-t-[0.5px] border-ios-sep bg-[var(--ios-bar)] px-3 py-2 backdrop-blur-xl" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <textarea rows={1} className="max-h-32 min-h-9 flex-1 resize-none rounded-[18px] border-[0.5px] border-ios-sep bg-ios-cell px-3.5 py-1.5 t-body outline-none [field-sizing:content]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Messaggio" aria-label="Messaggio" />
          <button disabled={!text.trim()} className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#007aff] text-white disabled:opacity-40" aria-label="Invia"><ArrowUp size={19} strokeWidth={2.5} /></button>
        </form>
      </div>
    </Screen>
  );
}

function Bubble({ mine, lastOf, text, onDelete }: { mine: boolean; lastOf: boolean; text: string; onDelete: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const lp = useLongPress(() => contextMenu(ref.current, [
    { label: "Copia", onPress: () => void navigator.clipboard.writeText(text) },
    ...(mine ? [{ label: "Elimina", icon: Trash2, destructive: true, onPress: onDelete }] : []),
  ]));
  return (
    <div ref={ref} {...lp.handlers} className={`max-w-[78%] select-none whitespace-pre-wrap break-words px-3.5 py-2 t-body ${mine ? "bg-[#007aff] text-white" : "bg-ios-cell"} ${lastOf ? (mine ? "rounded-[18px] rounded-br-[5px]" : "rounded-[18px] rounded-bl-[5px]") : "rounded-[18px]"}`}>
      {text}
    </div>
  );
}
