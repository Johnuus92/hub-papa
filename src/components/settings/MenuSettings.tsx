"use client";

import { useHub } from "@/lib/store";
import { NAV } from "@/lib/nav";
import { FileText } from "lucide-react";

/** Impostazioni › Menu: ognuno tiene solo le sezioni che usa. Le sezioni nascoste restano raggiungibili da Ctrl+K. */
export default function MenuSettings() {
  const { state, update } = useHub();
  const hidden = new Set(state.settings.hiddenNav ?? []);
  const toggle = (href: string, show: boolean) =>
    update((s) => {
      const h = new Set(s.settings.hiddenNav ?? []);
      if (show) h.delete(href);
      else h.add(href);
      return { ...s, settings: { ...s.settings, hiddenNav: [...h] } };
    });
  const groups = NAV.map((g) => ({ title: g.title ?? "Tutti i giorni", items: g.items.filter((i) => i.href !== "/") })).concat([{ title: "Altro", items: [{ href: "/pagine", label: "Pagine personali", Icon: FileText }] }]);
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.title}>
          <h4 className="mb-1.5 text-[0.8em] font-semibold uppercase tracking-wide text-muted">{g.title}</h4>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {g.items.map(({ href, label, Icon }) => (
              <li key={href}>
                <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
                  <input type="checkbox" className="h-5 w-5" checked={!hidden.has(href)} onChange={(e) => toggle(href, e.target.checked)} />
                  <Icon size={17} className="text-muted" />
                  <span className="flex-1">{label}</span>
                  {href === "/lavoro" && !state.job.enabled && <span className="text-[0.8em] text-muted">si attiva da «Lavoro»</span>}
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
