"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Check, ChevronDown, MessageCircle, Pencil, Phone, RefreshCw, Send, Trash2, Users, Video } from "lucide-react";
import { startCall } from "@/lib/calls";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { newId } from "@/lib/defaults";
import { dmPeer, dmRoom, GROUP_ROOM, unreadStore, useUnread, waLink, type ChatMessage, type Profile } from "@/lib/chat";
import { displayName } from "@/lib/games/useGame";
import { MANUAL_CHOICES, STATUS_LABEL, statusOf, statusText, usePresence, type Manual, type Status } from "@/lib/presence";
import StatusDot from "@/components/people/StatusDot";
import type { WaContact } from "@/lib/types";

type Sel = { kind: "room"; room: string } | { kind: "wa"; id: string } | { kind: "nuovo" };

export default function ChatPage() {
  const { state, session } = useHub();
  const params = useSearchParams();
  const uid = session?.user.id ?? "";
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [sel, setSel] = useState<Sel>(() => (params.get("wa") ? { kind: "wa", id: params.get("wa")! } : { kind: "room", room: params.get("stanza") || GROUP_ROOM }));
  // clic su un avviso di messaggio con la Chat già aperta: si passa a quella conversazione
  const wanted = params.get("stanza");
  const [seenWanted, setSeenWanted] = useState(wanted);
  if (wanted !== seenWanted) {
    setSeenWanted(wanted);
    if (wanted) setSel({ kind: "room", room: wanted });
  }
  const unread = useUnread();
  const presence = usePresence();
  const online = !!supabase && !!uid;

  useEffect(() => {
    if (!supabase || !uid) return;
    supabase
      .from("hub_profiles")
      .select("user_id,name,avatar_url")
      .order("name")
      .then(({ data }) => setProfiles(((data ?? []) as Profile[]).filter((p) => p.user_id !== uid)));
  }, [uid]);

  const roomName = (room: string) => (room === GROUP_ROOM ? "Tutti" : profiles.find((p) => p.user_id === dmPeer(room, uid))?.name ?? "Conversazione");
  // stanze private con utenti non (ancora) nella lista profili
  const extraRooms = Object.keys(unread).filter((r) => r.startsWith("dm:") && !profiles.some((p) => dmRoom(uid, p.user_id) === r));

  return (
    <div className="page flex h-full flex-col gap-5">
      <header>
        <h1 className="page-title">Chat</h1>
        <p className="text-muted">Scrivi a chi usa l&apos;hub, oppure apri al volo una chat WhatsApp con i tuoi contatti.</p>
      </header>
      <div className="grid min-h-[70vh] flex-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="card flex flex-col gap-1 p-3">
          <div className="px-2 pt-1 pb-1 text-[0.8em] font-semibold uppercase tracking-wide text-muted">Nell&apos;hub</div>
          {!online ? (
            <p className="px-2 pb-2 text-[0.9em] text-muted">La chat dell&apos;hub funziona con l&apos;accesso Google attivo sul sito.</p>
          ) : (
            <>
              <MyStatus mine={statusOf(uid, presence)} />
              <RoomButton active={sel.kind === "room" && sel.room === GROUP_ROOM} onClick={() => setSel({ kind: "room", room: GROUP_ROOM })} unread={unread[GROUP_ROOM]} icon={<Users size={18} />} label="Tutti" sub="Chat di gruppo" />
              {profiles.map((p) => {
                const room = dmRoom(uid, p.user_id);
                return <RoomButton key={p.user_id} active={sel.kind === "room" && sel.room === room} onClick={() => setSel({ kind: "room", room })} unread={unread[room]} icon={<Avatar p={p} />} status={statusOf(p.user_id, presence)} label={p.name || "Utente"} sub={statusText(p.user_id, presence)} />;
              })}
              {extraRooms.map((room) => <RoomButton key={room} active={sel.kind === "room" && sel.room === room} onClick={() => setSel({ kind: "room", room })} unread={unread[room]} icon={<MessageCircle size={18} />} label="Nuovo messaggio" sub="Conversazione privata" />)}
              {profiles.length === 0 && <p className="px-2 text-[0.85em] text-muted">Gli altri utenti compaiono qui appena accedono all&apos;hub.</p>}
            </>
          )}

          <div className="mt-4 flex items-center justify-between px-2 pb-1">
            <span className="text-[0.8em] font-semibold uppercase tracking-wide text-muted">WhatsApp</span>
            <button className="text-[0.85em] text-primary hover:underline" onClick={() => setSel({ kind: "nuovo" })}>+ Aggiungi</button>
          </div>
          {state.chat.contacts.length === 0 && <p className="px-2 text-[0.85em] text-muted">Aggiungi i contatti con cui scrivi più spesso: si aprono in WhatsApp con un clic.</p>}
          {state.chat.contacts.map((c) => (
            <RoomButton key={c.id} active={sel.kind === "wa" && sel.id === c.id} onClick={() => setSel({ kind: "wa", id: c.id })} icon={<WaIcon />} label={c.name} sub={c.phone} />
          ))}
        </aside>

        <section className="card flex min-h-0 flex-col p-0">
          {sel.kind === "room" && online ? (
            <Conversation key={sel.room} room={sel.room} title={roomName(sel.room)} status={sel.room === GROUP_ROOM ? groupStatus(presence.online, profiles) : statusText(dmPeer(sel.room, uid), presence)} peer={sel.room === GROUP_ROOM ? undefined : statusOf(dmPeer(sel.room, uid), presence)} uid={uid} name={displayName(state, session?.user.user_metadata)} />
          ) : sel.kind === "wa" ? (
            <WaPanel key={sel.id} contact={state.chat.contacts.find((c) => c.id === sel.id) ?? null} onDeleted={() => setSel({ kind: "room", room: GROUP_ROOM })} />
          ) : sel.kind === "nuovo" ? (
            <ContactForm onSaved={(id) => setSel({ kind: "wa", id })} />
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-muted">Scegli un contatto WhatsApp a sinistra, oppure attiva l&apos;accesso con Google per la chat dell&apos;hub.</div>
          )}
        </section>
      </div>
    </div>
  );
}

/** Il proprio stato, scelto come in Teams: automatico oppure fisso. */
function MyStatus({ mine }: { mine: Status }) {
  const { state, update } = useHub();
  const [open, setOpen] = useState(false);
  const manual: Manual = state.settings.presence ?? "auto";
  const shown: Status = manual === "auto" ? (mine === "offline" ? "available" : mine) : MANUAL_CHOICES.find((c) => c.value === manual)!.status;
  const label = manual === "offline" ? "Mostra offline" : STATUS_LABEL[shown];
  const pick = (v: Manual) => {
    update((s) => ({ ...s, settings: { ...s.settings, presence: v === "auto" ? undefined : v } }));
    setOpen(false);
  };
  return (
    <div className="relative mb-2" data-tour="chat-stato">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 rounded-xl border border-line bg-background px-3 py-2 text-left hover:bg-hover">
        <StatusDot status={shown} size={12} ring="transparent" />
        <span className="flex-1">
          <span className="block text-[0.75em] text-muted">Il tuo stato</span>
          <span className="block font-medium">{label}{manual === "auto" && <span className="font-normal text-muted"> · automatico</span>}</span>
        </span>
        <ChevronDown size={16} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-line bg-background p-1 shadow-xl">
            {MANUAL_CHOICES.map((c) => (
              <button key={c.value} role="menuitemradio" aria-checked={manual === c.value} onClick={() => pick(c.value)} className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-hover ${manual === c.value ? "bg-hover" : ""}`}>
                <span className="mt-0.5">{c.value === "auto" ? <RefreshCw size={14} className="text-muted" /> : <StatusDot status={c.status} size={12} ring="transparent" />}</span>
                <span className="flex-1">
                  <span className="block font-medium">{c.label}</span>
                  {c.hint && <span className="block text-[0.8em] text-muted">{c.hint}</span>}
                </span>
                {manual === c.value && <Check size={15} className="mt-0.5 text-primary" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function groupStatus(online: ReadonlySet<string>, profiles: Profile[]) {
  const names = profiles.filter((p) => online.has(p.user_id)).map((p) => p.name || "Utente");
  return names.length ? `Online: ${names.join(", ")}` : "Nessun altro online adesso";
}

function RoomButton({ active, onClick, icon, label, sub, unread, status }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; sub?: string; unread?: number; status?: Status }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-3 rounded-xl px-2 py-2 text-left ${active ? "bg-background shadow-sm" : "hover:bg-hover"}`}>
      <span className="relative shrink-0">
        <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-hover">{icon}</span>
        {status && <StatusDot status={status} size={11} className="absolute -right-1 -bottom-1" ring={active ? "var(--background)" : "var(--surface)"} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{label}</span>
        {sub && <span className="block truncate text-[0.82em] text-muted">{sub}</span>}
      </span>
      {!!unread && <span className="rounded-full bg-accent px-2 text-[0.8em] font-semibold text-primary-fg">{unread}</span>}
    </button>
  );
}

function Avatar({ p }: { p: Profile }) {
  // eslint-disable-next-line @next/next/no-img-element -- foto profilo Google
  return p.avatar_url ? <img src={p.avatar_url} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : <span className="font-semibold">{(p.name || "?")[0].toUpperCase()}</span>;
}

function WaIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="#25D366" aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4a.5.5 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4 5.2 5.2 0 0 0 3.2.7 2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });

function Conversation({ room, title, status, peer, uid, name }: { room: string; title: string; status: string; peer?: Status; uid: string; name: string }) {
  const { update } = useHub();
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let alive = true;
    client
      .from("chat_messages")
      .select("*")
      .eq("room", room)
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setErr("Chat non disponibile: esegui di nuovo supabase/schema.sql per creare le tabelle della chat.");
        else setMsgs(((data ?? []) as ChatMessage[]).reverse());
      });
    const ch = client
      .channel(`stanza-${room}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter: `room=eq.${room}` }, (p) => {
        const m = p.new as ChatMessage;
        setMsgs((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_messages" }, (p) => {
        const id = (p.old as { id?: number }).id;
        setMsgs((list) => list.filter((x) => x.id !== id));
      })
      .subscribe();
    return () => {
      alive = false;
      void client.removeChannel(ch);
    };
  }, [room]);

  // segna come letti
  const last = msgs[msgs.length - 1]?.created_at;
  useEffect(() => {
    unreadStore.clear(room);
    if (last) update((s) => (s.chat.lastRead[room] === last ? s : { ...s, chat: { ...s.chat, lastRead: { ...s.chat.lastRead, [room]: last } } }));
    end.current?.scrollIntoView({ block: "end" });
  }, [last, room, update]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || !supabase) return;
    setText("");
    const { data, error } = await supabase.from("chat_messages").insert({ room, user_id: uid, name, body: body.slice(0, 2000) }).select().single();
    if (error) {
      setErr("Messaggio non inviato: " + error.message);
      setText(body);
    } else setMsgs((list) => (list.some((x) => x.id === (data as ChatMessage).id) ? list : [...list, data as ChatMessage]));
  }

  async function remove(id: number) {
    await supabase?.from("chat_messages").delete().eq("id", id);
    setMsgs((list) => list.filter((x) => x.id !== id));
  }

  const grouped = useMemo(() => msgs.map((m, i) => ({ m, newDay: i === 0 || m.created_at.slice(0, 10) !== msgs[i - 1].created_at.slice(0, 10), sameAuthor: i > 0 && msgs[i - 1].user_id === m.user_id })), [msgs]);

  return (
    <>
      <div className="flex items-center gap-2 border-b border-line px-5 py-3">
        <div className="min-w-0">
          <h2 className="text-[1.15em] font-semibold">{title}</h2>
          <p className="flex items-center gap-1.5 truncate text-[0.85em] text-muted">
            {peer && <StatusDot status={peer} size={10} ring="transparent" />}
            {status}
          </p>
        </div>
        {room !== GROUP_ROOM && (
          <div className="ml-auto flex gap-1" data-tour="chat-chiama">
            {([false, true] as const).map((video) => (
              <button
                key={String(video)}
                type="button"
                aria-label={video ? `Videochiama ${title}` : `Chiama ${title}`}
                title={video ? "Videochiamata" : "Chiamata vocale"}
                onClick={() => startCall(dmPeer(room, uid), title, video).catch((e: Error) => setErr(e.message))}
                className="flex h-10 w-10 items-center justify-center rounded-full text-primary hover:bg-hover"
              >
                {video ? <Video size={20} /> : <Phone size={19} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-5 py-4" style={{ maxHeight: "62vh" }}>
        {err && <p className="text-critical">{err}</p>}
        {msgs.length === 0 && !err && <p className="m-auto text-muted">Nessun messaggio. Scrivi tu il primo!</p>}
        {grouped.map(({ m, newDay, sameAuthor }) => {
          const mine = m.user_id === uid;
          return (
            <div key={m.id}>
              {newDay && <div className="my-3 text-center text-[0.8em] capitalize text-muted">{dayLabel(m.created_at)}</div>}
              <div className={`group flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 ${mine ? "bg-primary text-primary-fg" : "bg-hover"} ${sameAuthor && !newDay ? "mt-0.5" : "mt-2"}`}>
                  {!mine && room === GROUP_ROOM && (!sameAuthor || newDay) && <div className="text-[0.8em] font-semibold text-accent">{m.name}</div>}
                  <div className="whitespace-pre-wrap break-words">{m.body}</div>
                  <div className={`mt-0.5 flex items-center justify-end gap-2 text-[0.72em] ${mine ? "text-primary-fg/75" : "text-muted"}`}>
                    {mine && <button className="hidden group-hover:inline" onClick={() => remove(m.id)} aria-label="Elimina messaggio"><Trash2 size={12} /></button>}
                    {new Date(m.created_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
        <textarea
          className="input min-h-11 flex-1 resize-none"
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={`Scrivi a ${title}… (Invio per mandare)`}
          aria-label="Messaggio"
        />
        <button className="btn-primary flex h-11 w-11 items-center justify-center rounded-full" aria-label="Invia"><Send size={18} /></button>
      </form>
    </>
  );
}

function WaPanel({ contact, onDeleted }: { contact: WaContact | null; onDeleted: () => void }) {
  const { update } = useHub();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  if (!contact) return <div className="p-8 text-muted">Contatto non trovato.</div>;
  if (editing) return <ContactForm contact={contact} onSaved={() => setEditing(false)} />;
  return (
    <div className="flex flex-col gap-5 p-6">
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366]/15"><WaIcon /></span>
        <div className="flex-1">
          <h2 className="text-[1.4em] font-bold">{contact.name}</h2>
          <p className="text-muted">{contact.phone}</p>
        </div>
        <button className="btn-icon" onClick={() => setEditing(true)} aria-label="Modifica"><Pencil size={16} /></button>
        <button className="btn-icon" onClick={() => { if (confirm(`Togliere ${contact.name} dai contatti?`)) { update((s) => ({ ...s, chat: { ...s.chat, contacts: s.chat.contacts.filter((c) => c.id !== contact.id) } })); onDeleted(); } }} aria-label="Elimina"><Trash2 size={16} /></button>
      </div>
      <a href={waLink(contact.phone)} target="_blank" rel="noreferrer" className="btn self-start border-0 bg-[#25D366] text-white hover:brightness-95">Apri la chat in WhatsApp</a>
      <div className="flex flex-col gap-2">
        <label className="font-medium" htmlFor="wa-text">Oppure prepara qui il messaggio</label>
        <textarea id="wa-text" className="input min-h-32" value={text} onChange={(e) => setText(e.target.value)} placeholder="Scrivi il messaggio: si apre WhatsApp già compilato, tu premi Invia." />
        <a href={waLink(contact.phone, text)} target="_blank" rel="noreferrer" className={`btn btn-primary self-start ${text.trim() ? "" : "pointer-events-none opacity-50"}`}><Send size={16} /> Continua su WhatsApp</a>
      </div>
      <p className="text-[0.85em] text-muted">
        WhatsApp non permette di leggere o mandare messaggi da altri siti: il pulsante apre WhatsApp Web (o l&apos;app WhatsApp sul computer, se installata) già sulla chat giusta.
      </p>
    </div>
  );
}

function ContactForm({ contact, onSaved }: { contact?: WaContact; onSaved: (id: string) => void }) {
  const { update } = useHub();
  const [name, setName] = useState(contact?.name ?? "");
  const [phone, setPhone] = useState(contact?.phone ?? "");
  const valid = name.trim() && phone.replace(/\D/g, "").length >= 8;
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const c: WaContact = { id: contact?.id ?? newId(), name: name.trim(), phone: phone.trim() };
    update((s) => ({ ...s, chat: { ...s.chat, contacts: contact ? s.chat.contacts.map((x) => (x.id === c.id ? c : x)) : [...s.chat.contacts, c].sort((a, b) => a.name.localeCompare(b.name, "it")) } }));
    onSaved(c.id);
  };
  return (
    <form onSubmit={save} className="flex max-w-md flex-col gap-3 p-6">
      <h2 className="text-[1.3em] font-bold">{contact ? "Modifica contatto" : "Nuovo contatto WhatsApp"}</h2>
      <label className="flex flex-col gap-1">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Pierluigi" /></label>
      <label className="flex flex-col gap-1">Numero di cellulare<input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Es. +39 333 123 4567" inputMode="tel" /></label>
      <p className="text-[0.85em] text-muted">Se non metti il prefisso, uso quello italiano (+39).</p>
      <button className="btn btn-primary self-start" disabled={!valid}>Salva</button>
    </form>
  );
}
