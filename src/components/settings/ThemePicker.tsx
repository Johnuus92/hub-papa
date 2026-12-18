"use client";

import { Check } from "lucide-react";
import { useHub } from "@/lib/store";
import { ALL_SKINS, skinOf, type Skin } from "@/lib/themes";

/** Sceglie il tema: imposta anche chiaro/scuro, così ogni parte dell'hub (e i widget esterni) resta coerente. */
export function pickSkin(s: Skin) {
  return (st: import("@/lib/types").HubState) => ({ ...st, settings: { ...st.settings, theme: s.mode, skin: s.id === "chiaro" || s.id === "scuro" ? undefined : s.id } });
}

/** Anteprima del tema: cornice, pannello, testo e colori principali. */
export function Swatch({ s, size = 44 }: { s: Skin; size?: number }) {
  const v = s.vars;
  return (
    <span aria-hidden className="relative block shrink-0 overflow-hidden rounded-xl ring-1 ring-black/10" style={{ width: size, height: size * 0.72, background: v.background }}>
      <span className="absolute inset-y-0 left-0" style={{ width: "28%", background: v.frame }} />
      <span className="absolute rounded-sm" style={{ left: "36%", top: "18%", width: "52%", height: "14%", background: v.foreground, opacity: 0.85 }} />
      <span className="absolute rounded-sm" style={{ left: "36%", top: "44%", width: "52%", height: "34%", background: v.surface }} />
      <span className="absolute rounded-full" style={{ left: "42%", top: "52%", width: "18%", height: "18%", background: v.primary }} />
      <span className="absolute rounded-full" style={{ left: "64%", top: "52%", width: "18%", height: "18%", background: v.accent }} />
    </span>
  );
}

export default function ThemePicker({ compact = false, onPick }: { compact?: boolean; onPick?: () => void }) {
  const { state, update } = useHub();
  const cur = skinOf(state.settings.skin, state.settings.theme).id;
  return (
    <div role="radiogroup" aria-label="Tema" className={compact ? "grid grid-cols-4 gap-1.5" : "grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2"}>
      {ALL_SKINS.map((s) => {
        const on = s.id === cur;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={on}
            title={`${s.label}: ${s.hint}`}
            onClick={() => {
              update(pickSkin(s));
              onPick?.();
            }}
            className={`relative flex items-center gap-2 rounded-xl border text-left transition ${compact ? "flex-col p-1.5" : "p-2"} ${on ? "border-primary ring-2 ring-primary/30" : "border-line hover:bg-hover"}`}
          >
            <Swatch s={s} size={compact ? 46 : 48} />
            <span className={`min-w-0 ${compact ? "w-full text-center text-[0.72em] leading-tight" : "flex-1"}`}>
              <span className="block truncate font-medium">{s.label}</span>
              {!compact && <span className="block truncate text-[0.8em] text-muted">{s.hint}</span>}
            </span>
            {on && <Check size={14} className={`text-primary ${compact ? "absolute top-1 right-1" : ""}`} />}
          </button>
        );
      })}
    </div>
  );
}
