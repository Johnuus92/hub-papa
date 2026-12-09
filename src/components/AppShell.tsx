"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useHub } from "@/lib/store";

const FONT_SIZES = { normale: "16px", grande: "18px", "molto-grande": "21px" } as const;

const NAV = [
  { href: "/", label: "Home" },
  { href: "/budget", label: "Budget familiare" },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const { state, ready } = useHub();
  const path = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.settings.theme;
    root.style.fontSize = FONT_SIZES[state.settings.fontScale];
  }, [state.settings.theme, state.settings.fontScale]);

  return (
    <>
      <nav className="border-b border-line bg-surface" aria-label="Sezioni">
        <ul className="mx-auto flex max-w-7xl gap-1 px-4">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-block border-b-2 px-4 py-3 font-medium ${active ? "border-primary text-primary" : "border-transparent hover:bg-hover"}`}
                >
                  {n.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {ready ? children : null}
    </>
  );
}
