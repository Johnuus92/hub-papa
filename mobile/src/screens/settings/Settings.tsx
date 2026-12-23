"use client";

import { useState } from "react";
import { Bell, BellRing, BriefcaseBusiness, ChartCandlestick, CloudSun, HardDrive, LayoutGrid, Lightbulb, Link2, Music, Newspaper, PanelBottom, PanelLeft, RefreshCw, SquarePlay, Trophy, UserRound, Wand2, type LucideIcon } from "lucide-react";
import { useHub } from "@/lib/store";
import Screen from "@m/ui/Screen";
import { Row, SearchField, Section } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import { Avatar } from "@m/screens/chat/Chat";

export interface SectionDef { id: string; title: string; sub: string; Icon: LucideIcon; color: string }
export const GROUPS: { title: string; items: SectionDef[] }[] = [
  { title: "Generale", items: [
    { id: "notifiche", title: "Notifiche", sub: "Avvisi anche ad app chiusa e cosa ricevere", Icon: BellRing, color: "#ff3b30" },
    { id: "profilo", title: "Aspetto", sub: "Nome, testo, tema", Icon: UserRound, color: "#5856d6" },
    { id: "schede", title: "Barra in basso", sub: "Le 4 sezioni sempre a portata di pollice", Icon: PanelBottom, color: "#007aff" },
    { id: "menu", title: "Sezioni", sub: "Quali sezioni vedere in «Altro»", Icon: PanelLeft, color: "#8e8e93" },
    { id: "riquadri", title: "Pagina Oggi", sub: "Riquadri e ordine", Icon: LayoutGrid, color: "#32ade6" },
    { id: "configurazione", title: "Configurazione guidata", sub: "Riprendi o ricomincia i primi passi", Icon: Wand2, color: "#af52de" },
    { id: "guida", title: "Come si usa", sub: "Gesti e scorciatoie dell'app", Icon: Lightbulb, color: "#ffcc00" },
  ] },
  { title: "Informazione", items: [
    { id: "notizie", title: "Notizie", sub: "Siti seguiti e aggiornamento", Icon: Newspaper, color: "#ff3b30" },
    { id: "sport", title: "Sport", sub: "Squadre, canali TV, avvisi", Icon: Trophy, color: "#34c759" },
    { id: "meteo", title: "Meteo", sub: "La tua città", Icon: CloudSun, color: "#ff9500" },
  ] },
  { title: "Multimedia", items: [
    { id: "media", title: "Video e podcast", sub: "Canali YouTube e podcast", Icon: SquarePlay, color: "#ff2d55" },
    { id: "spotify", title: "Spotify", sub: "Ascolto dentro l'hub", Icon: Music, color: "#1db954" },
  ] },
  { title: "Finanza e lavoro", items: [
    { id: "mercati", title: "Mercati", sub: "Titoli e indici da seguire", Icon: ChartCandlestick, color: "#30b0c7" },
    { id: "lavoro", title: "Lavoro", sub: "Orario, ferie e permessi", Icon: BriefcaseBusiness, color: "#a2845e" },
    { id: "scadenze", title: "Scadenze e festività", sub: "Fisco, ponti, santo patrono", Icon: Bell, color: "#ff9500" },
  ] },
  { title: "Account e dati", items: [
    { id: "collegamenti", title: "Account Google", sub: "Gmail e Google Calendar", Icon: Link2, color: "#007aff" },
    { id: "sincronizzazione", title: "Sincronizzazione", sub: "Drive, iCloud, calendari", Icon: RefreshCw, color: "#32ade6" },
    { id: "dati", title: "Dati e backup", sub: "Salvataggio, versioni precedenti, backup", Icon: HardDrive, color: "#636366" },
  ] },
];

/** Impostazioni come quelle dell'iPhone: profilo in alto, voci a gruppi, ognuna apre la sua schermata. */
export default function Settings() {
  const { state, session } = useHub();
  const nav = useNav();
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !t || `${i.title} ${i.sub}`.toLowerCase().includes(t)) })).filter((g) => g.items.length);
  const name = state.settings.userName || (session?.user.user_metadata?.full_name as string | undefined) || "Il mio profilo";
  return (
    <Screen title="Impostazioni" large header={<SearchField value={q} onChange={setQ} placeholder="Cerca" />}>
      {!t && (
        <Section>
          <Row leading={<Avatar p={{ name, avatar_url: state.settings.avatar ?? null }} size={58} />} title={<span className="t-title3">{name}</span>} subtitle={session?.user.email ? "Account, foto e salvataggio" : "Foto e salvataggio"} chevron onPress={() => nav.push("/profilo")} />
        </Section>
      )}
      {groups.map((g) => (
        <Section key={g.title} header={t ? g.title : undefined}>
          {g.items.map((it) => <Row key={it.id} icon={it.Icon} iconBg={it.color} title={it.title} subtitle={t ? it.sub : undefined} chevron onPress={() => nav.push(`/impostazioni/sezione?s=${it.id}`)} />)}
        </Section>
      ))}
      {!groups.length && <p className="px-8 text-center t-sub text-ios-label2">Nessuna impostazione trovata.</p>}
      <p className="px-8 pb-6 text-center t-foot text-ios-label2">Le impostazioni sono le stesse del sito sul computer: quello che cambi qui vale anche là.</p>
    </Screen>
  );
}
