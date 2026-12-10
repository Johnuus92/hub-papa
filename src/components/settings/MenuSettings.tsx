"use client";

import { useHub } from "@/lib/store";
import { HIDEABLE } from "@/lib/nav";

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
  return (
    <div className="flex flex-col gap-2">
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {HIDEABLE.map(({ href, label, Icon }) => (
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
  );
}
