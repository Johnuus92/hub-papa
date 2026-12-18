"use client";

import { useEffect, useState } from "react";
import { MessageCircle, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { newId } from "@/lib/defaults";
import { dmRoom, GROUP_ROOM, useUnread, waLink, type Profile } from "@/lib/chat";
import type { WaContact } from "@/lib/types";
import { statusText, usePresence } from "@/lib/presence";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, Empty, Row, Section } from "@m/ui/kit";
import { actionSheet, confirm, SwipeRow } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";
import { openExternal } from "@m/system/device";

export function Avatar({ p, size = 44, online }: { p?: Pick<Profile, "name" | "avatar_url"> | null; size?: number; online?: boolean }) {
  if (online)
    return (
      <span className="relative shrink-0" style={{ width: size, height: size }}>
        <Avatar p={p} size={size} />
        <span className="absolute right-0 bottom-0 rounded-full border-2 border-[var(--ios-cell)] bg-[#34c759]" style={{ width: size * 0.3, height: size * 0.3 }} />
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element -- foto profilo
  if (p?.avatar_url) return <img src={p.avatar_url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} referrerPolicy="no-referrer" />;
  return <span className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#a1a1a6] to-[#8e8e93] font-semibold text-white" style={{ width: size, height: size }}>{(p?.name || "?").slice(0, 1).toUpperCase()}</span>;
}
const WA = "#25D366";

/** Chat come Messaggi: conversazioni dell'hub (gruppo e private) e contatti WhatsApp. */
export default function Chat() {
  const { state, session, update } = useHub();
  const nav = useNav();
  const uid = session?.user.id ?? "";
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [form, setForm] = useState<WaContact | "nuovo" | null>(null);
  const unread = useUnread();
  const presence = usePresence();
  const online = !!supabase && !!uid;
  useEffect(() => {
    if (!supabase || !uid) return;
    supabase.from("hub_profiles").select("user_id,name,avatar_url").order("name").then(({ data }) => setProfiles(((data ?? []) as Profile[]).filter((p) => p.user_id !== uid)));
  }, [uid]);
  const extraRooms = Object.keys(unread).filter((r) => r.startsWith("dm:") && !profiles.some((p) => dmRoom(uid, p.user_id) === r));
  const room = (r: string, title: string) => nav.push(`/chat/stanza?r=${encodeURIComponent(r)}&t=${encodeURIComponent(title)}`);
  const dot = (n?: number) => (n ? <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#007aff] px-1.5 t-cap2 font-semibold text-white">{n}</span> : undefined);
  const contactMenu = (c: WaContact) => actionSheet({ title: c.name, message: c.phone, actions: [
    { label: "Apri in WhatsApp", onPress: () => openExternal(waLink(c.phone)) },
    { label: "Modifica", icon: Pencil, onPress: () => setForm(c) },
    { label: "Togli dai contatti", destructive: true, onPress: async () => { if (await confirm({ title: `Togliere ${c.name}?`, ok: "Togli", destructive: true })) update((s) => ({ ...s, chat: { ...s.chat, contacts: s.chat.contacts.filter((x) => x.id !== c.id) } })); } },
  ] });
  return (
    <Screen title="Chat" large right={<BarButton icon={Plus} label="Nuovo contatto WhatsApp" onPress={() => setForm("nuovo")} />}>
      <Section header="Nell'hub" footer={online ? (profiles.length ? undefined : "Gli altri utenti compaiono qui appena accedono all'hub.") : "La chat dell'hub funziona con l'accesso Google attivo."}>
        {online && (
          <>
            <Row leading={<span className="flex h-11 w-11 items-center justify-center rounded-full bg-tint text-white"><Users size={22} /></span>} title={<span className="t-headline">Tutti</span>} subtitle="Chat di gruppo" trailing={dot(unread[GROUP_ROOM])} chevron onPress={() => room(GROUP_ROOM, "Tutti")} />
            {profiles.map((p) => (
              <Row key={p.user_id} leading={<Avatar p={p} online={presence.online.has(p.user_id)} />} title={<span className="t-headline">{p.name || "Utente"}</span>} subtitle={statusText(p.user_id, presence)} trailing={dot(unread[dmRoom(uid, p.user_id)])} chevron onPress={() => room(dmRoom(uid, p.user_id), p.name || "Utente")} />
            ))}
            {extraRooms.map((r) => <Row key={r} leading={<span className="flex h-11 w-11 items-center justify-center rounded-full bg-ios-fill"><MessageCircle size={20} /></span>} title="Nuovo messaggio" trailing={dot(unread[r])} chevron onPress={() => room(r, "Conversazione")} />)}
          </>
        )}
      </Section>
      <Section header="WhatsApp" footer="Si apre WhatsApp già sulla chat giusta. Scorri a sinistra per togliere un contatto, tieni premuto per modificarlo.">
        {state.chat.contacts.map((c) => (
          <SwipeRow key={c.id} right={[{ label: "Togli", color: "var(--ios-red)", icon: Trash2, onPress: () => update((s) => ({ ...s, chat: { ...s.chat, contacts: s.chat.contacts.filter((x) => x.id !== c.id) } })) }]}>
            <Row leading={<span className="flex h-11 w-11 items-center justify-center rounded-full text-white" style={{ background: WA }}><MessageCircle size={22} /></span>} title={<span className="t-headline">{c.name}</span>} subtitle={c.phone} chevron onPress={() => openExternal(waLink(c.phone))} onLongPress={() => contactMenu(c)} />
          </SwipeRow>
        ))}
        {!state.chat.contacts.length && <div className="row-wrap"><Empty title="Nessun contatto" text="Aggiungi con + le persone a cui scrivi più spesso." /></div>}
      </Section>
      <ContactSheet value={form} onClose={() => setForm(null)} />
    </Screen>
  );
}

function ContactSheet({ value, onClose }: { value: WaContact | "nuovo" | null; onClose: () => void }) {
  const { update } = useHub();
  const contact = value && value !== "nuovo" ? value : undefined;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- apertura del foglio
    setName(contact?.name ?? ""); setPhone(contact?.phone ?? "");
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps -- solo all'apertura
  const valid = !!name.trim() && phone.replace(/\D/g, "").length >= 8;
  const save = () => {
    if (!valid) return;
    const c: WaContact = { id: contact?.id ?? newId(), name: name.trim(), phone: phone.trim() };
    update((s) => ({ ...s, chat: { ...s.chat, contacts: contact ? s.chat.contacts.map((x) => (x.id === c.id ? c : x)) : [...s.chat.contacts, c].sort((a, b) => a.name.localeCompare(b.name, "it")) } }));
    onClose();
  };
  return (
    <Sheet open={!!value} onClose={onClose} detent="medium" title={contact ? "Modifica contatto" : "Nuovo contatto"} left={<button onClick={onClose}>Annulla</button>} right={<button className="font-semibold disabled:opacity-40" disabled={!valid} onClick={save}>Salva</button>}>
      <div className="pt-4">
        <Section footer="Se non metti il prefisso, uso quello italiano (+39).">
          <input className="row ios-field" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="row ios-field" placeholder="Cellulare, es. 333 123 4567" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Section>
      </div>
    </Sheet>
  );
}
