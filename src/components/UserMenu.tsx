"use client";

import { CalendarClock, HardDrive, LayoutGrid, Link2, LogOut, Moon, Settings, Sun, type LucideIcon, Palette } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ThemePicker from "./settings/ThemePicker";
import { useHub } from "@/lib/store";

const LINKS: [string, LucideIcon, string][] = [
  ["/impostazioni#profilo", Settings, "Impostazioni"],
  ["/impostazioni#riquadri", LayoutGrid, "Pagina iniziale"],
  ["/impostazioni#scadenze", CalendarClock, "Scadenze automatiche"],
  ["/impostazioni#collegamenti", Link2, "Account Google"],
  ["/impostazioni#dati", HardDrive, "Dati e backup"],
];

/** Nome dell'utente in alto a destra, con il menu delle impostazioni. */
export default function UserMenu({ name, email, avatar, onSignOut }: { name: string; email: string; avatar?: string; onSignOut?: () => void }) {
  const { state, update } = useHub();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // chiude il menu quando si cambia pagina
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setOpen(false);
  }

  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const dark = state.settings.theme === "scuro";

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        className={`flex h-10 items-center gap-2 rounded-full pl-1 pr-3 text-frame-fg hover:bg-frame-hover ${open ? "bg-frame-hover" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Menu di ${name}`}
      >
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" width={32} height={32} className="rounded-full" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-[0.8em] font-semibold text-primary-fg">{initials || "?"}</span>
        )}
        <span className="hidden max-w-44 truncate font-medium md:inline">{name}</span>
        <span aria-hidden className="text-frame-muted">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-50 max-h-[calc(100vh-4rem)] w-80 overflow-y-auto rounded-2xl border border-line bg-background text-foreground shadow-2xl">
          <div className="border-b border-line px-4 py-3">
            <div className="truncate font-semibold">{name}</div>
            {email && <div className="truncate text-[0.85em] text-muted">{email}</div>}
          </div>
          <ul className="py-1">
            {LINKS.map(([href, Icon, label]) => (
              <li key={href}>
                <Link role="menuitem" href={href} className="flex items-center gap-3 px-4 py-2 hover:bg-hover" onClick={() => setOpen(false)}>
                  <Icon size={17} className="text-muted" aria-hidden />
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <button
                role="menuitem"
                className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-hover"
                onClick={() => update((s) => ({ ...s, settings: { ...s.settings, theme: dark ? "chiaro" : "scuro", skin: undefined } }))}
              >
                {dark ? <Sun size={17} className="text-muted" aria-hidden /> : <Moon size={17} className="text-muted" aria-hidden />}
                {dark ? "Tema chiaro" : "Tema scuro"}
              </button>
            </li>
          </ul>
          <div className="border-t border-line px-3 py-2.5" data-tour="temi">
            <div className="mb-2 flex items-center gap-2 px-1 text-[0.8em] font-semibold text-muted"><Palette size={14} aria-hidden /> Tema</div>
            <ThemePicker compact />
          </div>
          {onSignOut && (
            <div className="border-t border-line py-1">
              <button role="menuitem" className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-hover" onClick={onSignOut}>
                <LogOut size={17} className="text-muted" aria-hidden />
                Esci
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
