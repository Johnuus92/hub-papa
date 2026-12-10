"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useHub } from "@/lib/store";
import { PlayerProvider, usePlayer } from "@/lib/player";
import PlayerDock from "./PlayerDock";
import MediaWatcher from "./MediaWatcher";
import LoginScreen from "./LoginScreen";
import Onboarding from "./Onboarding";
import UserMenu from "./UserMenu";
import DeadlineWatcher from "./notifications/DeadlineWatcher";
import GoogleCalendarSync from "./calendar/GoogleCalendarSync";
import { useNotifications } from "./notifications/useNotifications";

const FONT_SIZES = { normale: "16px", grande: "18px", "molto-grande": "21px" } as const;

const NAV = [
  { href: "/", label: "Home" },
  { href: "/borsa", label: "Borsa" },
  { href: "/portafogli", label: "Portafogli" },
  { href: "/notizie", label: "Notizie" },
  { href: "/video", label: "Video" },
  { href: "/ascolta", label: "Podcast e audiolibri" },
  { href: "/budget", label: "Budget" },
  { href: "/calendario", label: "Calendario" },
  { href: "/posta", label: "Posta" },
];

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <PlayerProvider>
      <Shell>{children}</Shell>
    </PlayerProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { item } = usePlayer();
  const { state, ready, authStatus, session, signOut } = useHub();
  const path = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.settings.theme;
    root.style.fontSize = FONT_SIZES[state.settings.fontScale];
  }, [state.settings.theme, state.settings.fontScale]);

  if (authStatus === "verifica") return null;
  // pagine pubbliche (richieste da Google per la schermata di consenso)
  if (path === "/privacy" || path === "/termini") return <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>;
  if (authStatus === "ospite") return <LoginScreen />;

  const user = session?.user;
  const name = (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "";
  const avatar = user?.user_metadata?.avatar_url as string | undefined;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1920px] items-center gap-4 px-5 md:px-8 xl:gap-8 xl:px-12">
          <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Hub personale, pagina iniziale">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={36} height={36} className="rounded-lg" />
            <span className="hidden text-[1.1em] font-semibold tracking-tight 2xl:inline">Hub personale</span>
          </Link>
          <nav className="min-w-0 flex-1" aria-label="Sezioni">
            <ul className="flex h-16 items-stretch gap-0.5 overflow-x-auto">
              {NAV.map((n) => {
                const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
                return (
                  <li key={n.href} className="flex">
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center whitespace-nowrap border-b-2 px-3 font-medium ${active ? "border-primary text-primary" : "border-transparent text-foreground/80 hover:bg-hover hover:text-foreground"}`}
                    >
                      {n.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          {ready && <Bell active={path.startsWith("/notifiche")} />}
          <UserMenu name={name || state.settings.userName || "Utente"} email={user?.email ?? ""} avatar={avatar} onSignOut={user ? signOut : undefined} />
        </div>
      </header>
      <div className={item ? "pb-80" : undefined}>{ready ? children : null}</div>
      {ready && <MediaWatcher />}
      {ready && <DeadlineWatcher />}
      {ready && authStatus === "connesso" && <GoogleCalendarSync />}
      {ready && !state.settings.onboarded && !path.startsWith("/google") && <Onboarding onClose={() => {}} />}
      <PlayerDock />
    </>
  );
}

function Bell({ active }: { active: boolean }) {
  const { count } = useNotifications();
  return (
    <Link
      href="/notifiche"
      className={`relative inline-flex h-10 items-center gap-1.5 rounded-lg px-3 ${active ? "bg-primary/10 text-primary" : "hover:bg-hover"}`}
      aria-label={`Notifiche${count ? `, ${count} da vedere` : ""}`}
    >
      <span aria-hidden>🔔</span>
      <span className="hidden 2xl:inline">Notifiche</span>
      {count > 0 && (
        <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-critical px-1 text-center text-[0.7em] font-bold text-white">{count > 99 ? "99+" : count}</span>
      )}
    </Link>
  );
}
