"use client";

import Link from "next/link";
import { useNotifications } from "@/components/notifications/useNotifications";
import { formatEur } from "@/lib/budget";
import { parseIso } from "@/lib/agenda";

export default function Scadenze() {
  const { groups, media } = useNotifications();
  const list = groups.slice(0, 3).flatMap((g) => g.items.map((i) => ({ ...i, overdue: g.title === "Scaduti" }))).filter((i) => !i.done).slice(0, 6);
  return (
    <div className="flex flex-col gap-2">
      {list.length === 0 ? <p className="text-muted">Nessuna scadenza nei prossimi 7 giorni.</p> : (
        <ul className="flex flex-col divide-y divide-line">
          {list.map((i) => (
            <li key={i.key} className="flex items-center justify-between gap-2 py-1.5">
              <span className="min-w-0">
                <span className={`block truncate font-medium ${i.overdue ? "text-critical" : ""}`}>{i.overdue && "⚠ "}{i.title}</span>
                <span className="text-[0.85em] text-muted">{parseIso(i.date).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}</span>
              </span>
              {i.amount != null && <span className="tabular-nums">{i.sign < 0 ? "−" : "+"}{formatEur(i.amount)}</span>}
            </li>
          ))}
        </ul>
      )}
      {media.length > 0 && <p className="text-primary">{media.length} nuovi video o podcast</p>}
      <Link href="/notifiche" className="btn self-start">Tutte le notifiche</Link>
    </div>
  );
}
