import {
  Activity, Bell, Flame, HeartPulse, BriefcaseBusiness, CalendarDays, ChartCandlestick, FileText, Gamepad2, Headphones, Mail, MessageCircle, Newspaper, NotebookPen,
  Package, Palmtree, Radio, ShoppingCart, Trophy, SquareCheckBig, SquarePlay, Sun, Wallet, type LucideIcon,
} from "lucide-react";
import type { HubState } from "./types";

/** Voci del menu laterale. Tutte tranne «Oggi» si possono nascondere da Impostazioni › Menu. */
export type NavItem = { href: string; label: string; Icon: LucideIcon; badge?: "notifiche" | "chat" | "spesa"; emoji?: string };
export const NAV: { title?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/", label: "Oggi", Icon: Sun },
      { href: "/calendario", label: "Calendario", Icon: CalendarDays },
      { href: "/attivita", label: "Attività", Icon: SquareCheckBig },
      { href: "/abitudini", label: "Abitudini", Icon: Flame },
      { href: "/andamento", label: "Andamento", Icon: Activity },
      { href: "/salute", label: "Salute", Icon: HeartPulse },
      { href: "/note", label: "Note", Icon: NotebookPen },
      { href: "/spesa", label: "Lista della spesa", Icon: ShoppingCart, badge: "spesa" },
      { href: "/spedizioni", label: "Spedizioni", Icon: Package },
      { href: "/notifiche", label: "Notifiche", Icon: Bell, badge: "notifiche" },
    ],
  },
  { title: "Lavoro", items: [{ href: "/lavoro", label: "Ferie e permessi", Icon: Palmtree }] },
  {
    title: "Finanza",
    items: [
      { href: "/borsa", label: "Borsa", Icon: ChartCandlestick },
      { href: "/portafogli", label: "Portafogli", Icon: BriefcaseBusiness },
      { href: "/budget", label: "Budget", Icon: Wallet },
    ],
  },
  {
    title: "Informazione",
    items: [
      { href: "/notizie", label: "Notizie", Icon: Newspaper },
      { href: "/sport", label: "Sport", Icon: Trophy },
      { href: "/posta", label: "Posta", Icon: Mail },
    ],
  },
  {
    title: "Multimedia",
    items: [
      { href: "/video", label: "Video", Icon: SquarePlay },
      { href: "/ascolta", label: "Audio", Icon: Headphones },
      { href: "/radio", label: "Radio", Icon: Radio },
    ],
  },
  {
    title: "Tempo libero",
    items: [
      { href: "/giochi", label: "Giochi del giorno", Icon: Gamepad2 },
      { href: "/chat", label: "Chat", Icon: MessageCircle, badge: "chat" },
    ],
  },
];

/** Menu effettivo: senza le voci nascoste, «Lavoro» solo se attivato, più le pagine personali messe nel menu. */
export function visibleNav(nav: typeof NAV, state: HubState) {
  const hidden = new Set(state.settings.hiddenNav ?? []);
  const groups = nav
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => {
        if (i.href === "/") return true;
        if (i.href === "/lavoro") return state.job.enabled && state.job.leaves && !hidden.has(i.href);
        return !hidden.has(i.href);
      }),
    }))
    .map((g) => (g.title === "Lavoro" ? { ...g, title: state.job.name || "Lavoro" } : g));
  const pages = state.pages.list.filter((p) => p.inMenu);
  groups.push({ title: "Le mie pagine", items: [...pages.map((p) => ({ href: `/pagine?id=${p.id}`, label: p.title || "Senza titolo", Icon: FileText, emoji: p.icon })), { href: "/pagine", label: pages.length ? "Tutte le pagine" : "Pagine personali", Icon: FileText }] });
  if (hidden.has("/pagine")) groups[groups.length - 1].items = groups[groups.length - 1].items.filter((i) => i.href !== "/pagine" || pages.length > 0);
  return groups.filter((g) => g.items.length > 0);
}

/** Voci che si possono nascondere (per Impostazioni › Menu). */
export const HIDEABLE = NAV.flatMap((g) => g.items).filter((i) => i.href !== "/").concat([{ href: "/pagine", label: "Pagine personali", Icon: FileText }]);
