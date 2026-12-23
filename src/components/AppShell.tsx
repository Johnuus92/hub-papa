"use client";

import MomentIsland from "@/components/moments/MomentIsland";
import TourHost from "@/components/tour/Tour";
import NowPlaying from "@/components/NowPlaying";
import ParcelWatcher from "@/components/parcels/ParcelWatcher";
import ChessWatcher from "@/components/chess/ChessWatcher";
import SharedNotesSync from "@/components/notes/SharedNotesSync";
import ShoppingWatcher from "@/components/shopping/ShoppingWatcher";
import GoogleTasksSync from "@/components/calendar/GoogleTasksSync";
import { hasNews } from "@/lib/tour";
import Celebration from "@/components/moments/Celebration";
import UpcomingMoments from "@/components/moments/UpcomingMoments";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { bumpUsage } from "@/lib/usage";
import { useEffect, useState, type ReactNode } from "react";
import { Calculator, Timer, PanelLeft, Search, Settings } from "lucide-react";
import { useHub } from "@/lib/store";
import { PlayerProvider, usePlayer } from "@/lib/player";
import PlayerDock from "./PlayerDock";
import MediaWatcher from "./MediaWatcher";
import LoginScreen from "./LoginScreen";
import Onboarding from "./Onboarding";
import UserMenu from "./UserMenu";
import QuickLauncher, { openLauncher } from "./launcher/QuickLauncher";
import DeadlineWatcher from "./notifications/DeadlineWatcher";
import PaymentsWatcher from "./budget/PaymentsWatcher";
import GoogleCalendarSync from "./calendar/GoogleCalendarSync";
import ICloudCalendarSync from "./calendar/ICloudCalendarSync";
import SportWatcher from "./sport/SportWatcher";
import { useNotifications } from "./notifications/useNotifications";
import ChatWatcher from "./chat/ChatWatcher";
import CallHost from "./calls/CallOverlay";
import SharedWatcher from "./people/SharedWatcher";
import { totalUnread, useUnread } from "@/lib/chat";
import { useSpesaNews } from "@/lib/shopping/news";
import CalcOverlay, { toggleCalculator } from "./calc/CalcOverlay";
import { DriveWatcher } from "./settings/DriveSync";
import SpotifyEngine from "./spotify/SpotifyEngine";
import TimerOverlay, { TimerButton, TimerEngine, toggleTimer } from "./timer/TimerOverlay";

const FONT_SIZES = { normale: "16px", grande: "18px", "molto-grande": "21px" } as const;

import { applySkin } from "@/lib/themes";
import { NAV, visibleNav } from "@/lib/nav";

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <PlayerProvider>
      <Shell>{children}</Shell>
    </PlayerProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { item } = usePlayer();
  const { state, ready, authStatus, session, signOut, update } = useHub();
  const path = usePathname();
  const [sidebar, setSidebar] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    applySkin(root, state.settings.skin, state.settings.theme);
    root.style.fontSize = FONT_SIZES[state.settings.fontScale];
  }, [state.settings.theme, state.settings.skin, state.settings.fontScale]);

  // impara quali sezioni si usano di più (per il riassunto di Oggi)
  useEffect(() => {
    if (!ready || authStatus === "ospite") return;
    const sec = path.split("/")[1] || "oggi";
    update((s) => ({ ...s, usage: bumpUsage(s.usage, sec) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una volta per pagina
  }, [path, ready]);

  // chiude la barra laterale su schermi piccoli quando si cambia pagina
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setMobileOpen(false);
  }

  if (authStatus === "verifica") return null;
  // pagine pubbliche (richieste da Google per la schermata di consenso)
  if (path === "/privacy" || path === "/termini" || path === "/salute/collegato")
    return <main className="mx-auto min-h-screen max-w-3xl bg-background px-4 py-8 text-foreground">{children}</main>;
  if (authStatus === "ospite") return <LoginScreen />;

  const user = session?.user;
  const name = (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "";
  const avatar = state.settings.avatar || (user?.user_metadata?.avatar_url as string | undefined);

  return (
    <div className="app-frame relative flex h-dvh flex-col overflow-hidden text-frame-fg">
      <header className="flex h-14 shrink-0 items-center gap-3 px-3">
        <div className={`flex shrink-0 items-center gap-2 ${sidebar ? "lg:w-[236px]" : ""}`}>
          <button
            className="flex h-9 w-9 items-center justify-center rounded-full bg-frame-hover text-frame-muted hover:text-frame-fg"
            onClick={() => (window.matchMedia("(min-width: 1024px)").matches ? setSidebar((s) => !s) : setMobileOpen((o) => !o))}
            aria-label="Mostra o nascondi il menu"
          >
            <PanelLeft size={18} />
          </button>
          <Link href="/" className="flex items-center gap-2" aria-label="Hub personale, oggi">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={30} height={30} className="rounded-lg" />
            <span className="hidden font-semibold tracking-tight sm:inline">Hub personale</span>
          </Link>
        </div>
        <div className="flex min-w-0 flex-1 justify-center">
          <button
            onClick={openLauncher}
            className="flex h-10 w-full max-w-xl items-center gap-2 rounded-full bg-frame-hover px-4 text-frame-muted hover:text-frame-fg"
            aria-label="Cerca o crea qualsiasi cosa"
          >
            <Search size={17} />
            <span className="flex-1 truncate text-left">Cerca o crea qualsiasi cosa…</span>
            <kbd className="hidden rounded-md bg-frame px-1.5 py-0.5 text-[0.75em] sm:inline">Ctrl K</kbd>
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <NowPlaying />
          <TimerButton />
          <button
            onClick={toggleCalculator}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-frame-hover text-frame-muted hover:text-frame-fg"
            aria-label="Calcolatrice"
            title="Calcolatrice"
          >
            <Calculator size={18} />
          </button>
          <UserMenu name={name || state.settings.userName || "Utente"} email={user?.email ?? ""} avatar={avatar} onSignOut={user ? signOut : undefined} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {mobileOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} />}
        <aside
          className={`z-40 w-[248px] shrink-0 overflow-y-auto overscroll-contain px-3 pb-4 ${
            mobileOpen ? "fixed bottom-0 left-0 top-14 bg-frame" : "hidden"
          } ${sidebar ? "lg:static lg:block" : "lg:hidden"}`}
          aria-label="Sezioni"
        >
          {ready && <SideNav path={path} />}
        </aside>
        <main id="contenuto" className={`app-panel relative mb-2 mr-2 min-w-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl bg-background text-foreground ${sidebar ? "ml-2 lg:ml-0" : "ml-2"}`}>
          <div className={item ? "pb-80" : undefined}>{ready ? children : null}</div>
        </main>
      </div>

      {ready && <MediaWatcher />}
      {ready && <DeadlineWatcher />}
      {ready && <PaymentsWatcher />}
      {ready && <ChatWatcher />}
      {ready && <CallHost />}
      {ready && <SportWatcher />}
      {ready && authStatus === "connesso" && <ParcelWatcher />}
      {ready && <SharedWatcher />}
      {ready && <ChessWatcher />}
      {ready && authStatus === "connesso" && <SharedNotesSync />}
      {ready && authStatus === "connesso" && <ShoppingWatcher />}
      {ready && authStatus === "connesso" && <GoogleCalendarSync />}
      {ready && authStatus === "connesso" && <GoogleTasksSync />}
      {ready && authStatus === "connesso" && <ICloudCalendarSync />}
      {ready && authStatus === "connesso" && state.settings.driveSync && <DriveWatcher />}
      {ready && <QuickLauncher />}
      {ready && <MomentIsland />}
      {ready && <Celebration />}
      {ready && <UpcomingMoments />}
      {ready && <CalcOverlay />}
      {ready && <TimerOverlay />}
      {ready && <TimerEngine />}
      {ready && <SpotifyEngine />}
      {ready && <TourHost />}
      {ready && !state.settings.onboarded && !path.startsWith("/google") && <Onboarding onClose={() => {}} />}
      <PlayerDock />
    </div>
  );
}

function SideNav({ path }: { path: string }) {
  const { state } = useHub();
  const { count: notif } = useNotifications();
  const chat = totalUnread(useUnread());
  const spesa = useSpesaNews();
  return (
    <nav className="flex flex-col gap-5 pt-1">
      {visibleNav(NAV, state).map((g, gi) => (
        <div key={gi}>
          {g.title && <div className="mb-1 px-3 text-[0.78em] font-medium text-frame-muted">{g.title}</div>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map(({ href, label, Icon, badge, emoji }) => {
              const active = href === "/" ? path === "/" : path === href || path.startsWith(href + "/") || (href.includes("?") && path + "?" === href.split("?")[0] + "?");
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`nav-link flex items-center gap-3 rounded-xl px-3 py-2 ${active ? "nav-active bg-frame-hover font-semibold text-frame-fg" : "text-frame-muted hover:bg-frame-hover hover:text-frame-fg"}`}
                  >
                    {emoji ? <span className="w-[18px] text-center leading-none">{emoji}</span> : <Icon size={18} className={active && href === "/" ? "text-accent" : ""} />}
                    <span className="flex-1 truncate">{label}</span>
                    {!active && hasNews(href, state) && <span className="nav-news" title="Novità in questa sezione" aria-label="Novità" />}
                    {badge === "spesa" && spesa > 0 && !active && <span className="h-2.5 w-2.5 rounded-full bg-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_25%,transparent)]" title={`${spesa} novità nella lista`} aria-label="Novità nella lista della spesa" />}
                    {badge && badge !== "spesa" && (badge === "chat" ? chat : notif) > 0 && (
                      <span className="min-w-5 rounded-full bg-accent px-1.5 text-center text-[0.72em] font-bold text-white">{(badge === "chat" ? chat : notif) > 99 ? "99+" : badge === "chat" ? chat : notif}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <ul className="flex flex-col gap-0.5 border-t border-frame-line pt-3">
        <li>
          <button onClick={toggleCalculator} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-frame-muted hover:bg-frame-hover hover:text-frame-fg">
            <Calculator size={18} />
            Calcolatrice
          </button>
        </li>
        <li>
          <button onClick={toggleTimer} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-frame-muted hover:bg-frame-hover hover:text-frame-fg">
            <Timer size={18} />
            Timer e pomodoro
          </button>
        </li>
        <li>
          <Link
            href="/impostazioni"
            className={`flex items-center gap-3 rounded-xl px-3 py-2 ${path.startsWith("/impostazioni") ? "bg-frame-hover font-semibold text-frame-fg" : "text-frame-muted hover:bg-frame-hover hover:text-frame-fg"}`}
          >
            <Settings size={18} />
            Impostazioni
          </Link>
        </li>
      </ul>
    </nav>
  );
}
