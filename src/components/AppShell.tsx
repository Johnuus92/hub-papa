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
      <nav className="border-b border-line bg-surface" aria-label="Sezioni">
        <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-block whitespace-nowrap border-b-2 px-4 py-3 font-medium ${active ? "border-primary text-primary" : "border-transparent hover:bg-hover"}`}
                >
                  {n.label}
                </Link>
              </li>
            );
          })}
          <li className={user ? "ml-auto" : "ml-auto pr-2"}>{ready && <Bell active={path.startsWith("/notifiche")} />}</li>
          {user && (
            <li className=" flex items-center gap-2 py-2 pl-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {avatar && <img src={avatar} alt="" width={28} height={28} className="rounded-full" referrerPolicy="no-referrer" />}
              <span className="hidden max-w-48 truncate text-muted md:inline" title={user.email ?? ""}>{name}</span>
              <button className="btn py-1" onClick={signOut}>Esci</button>
            </li>
          )}
        </ul>
      </nav>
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
      className={`relative inline-flex items-center gap-1 border-b-2 px-3 py-3 ${active ? "border-primary text-primary" : "border-transparent hover:bg-hover"}`}
      aria-label={`Notifiche${count ? `, ${count} da vedere` : ""}`}
    >
      <span aria-hidden>🔔</span>
      <span className="hidden lg:inline">Notifiche</span>
      {count > 0 && (
        <span className="absolute right-0 top-1.5 min-w-5 rounded-full bg-critical px-1 text-center text-[0.7em] font-bold text-white">{count > 99 ? "99+" : count}</span>
      )}
    </Link>
  );
}
