"use client";

import { useHub } from "@/lib/store";
import { PRESETS, togglePreset } from "@/lib/scadenze-italia";

/** Interruttori per le scadenze automatiche (730, IMU, ISEE…). */
export default function PresetToggles() {
  const { state, update } = useHub();
  return (
    <ul className="flex flex-col gap-1">
      {PRESETS.map((p) => {
        const on = state.notifications.deadlines.some((d) => d.preset === p.id);
        return (
          <li key={p.id}>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1 h-5 w-5" checked={on} onChange={(e) => update((s) => togglePreset(s, p.id, e.target.checked))} />
              <span>
                <span className="block">{p.title}</span>
                <span className="block text-[0.85em] text-muted">{p.note.split(". ")[0].replace(/\.$/, "")}.</span>
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
