"use client";

import { Check, RefreshCw } from "lucide-react";
import { useHub } from "@/lib/store";
import { pickTheme, themeId, themeTokens, THEMES, type ThemeDef } from "@/lib/themes";
import { PHASE_LABEL, SKY_LABEL } from "@/lib/atmosphere";
import { refreshAtmosphere, useAtmosphereState } from "@/lib/useTheme";

export { pickTheme };

/** Anteprima minimale del tema: barra laterale, pannello, riga di testo, scheda con accento. */
export function Swatch({ t, size = 44 }: { t: ThemeDef; size?: number }) {
  const v = themeTokens(t);
  return (
    <span aria-hidden className="relative block shrink-0 overflow-hidden rounded-md" style={{ width: size, height: size * 0.68, background: v["bg-app"], boxShadow: `inset 0 0 0 1px ${v["border-default"]}` }}>
      <span className="absolute inset-y-0 left-0" style={{ width: "26%", background: v["bg-sidebar"], borderRight: `1px solid ${v["border-subtle"]}` }} />
      <span className="absolute rounded-[2px]" style={{ left: "34%", top: "16%", width: "44%", height: "11%", background: v["text-primary"] }} />
      <span className="absolute rounded-[3px]" style={{ left: "34%", top: "38%", width: "56%", height: "46%", background: v["surface-card"], boxShadow: `inset 0 0 0 1px ${v["border-subtle"]}` }} />
      <span className="absolute rounded-[2px]" style={{ left: "40%", top: "52%", width: "24%", height: "16%", background: v.accent }} />
    </span>
  );
}

/** Selettore dei dieci temi: compatto (menu dell'utente) o con descrizione (Impostazioni). */
export default function ThemePicker({ compact = false, onPick }: { compact?: boolean; onPick?: () => void }) {
  const { state, update } = useHub();
  const cur = themeId(state.settings.skin);
  const atmo = useAtmosphereState();
  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Tema" className={compact ? "grid grid-cols-2 gap-1" : "grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-1.5"}>
        {THEMES.map((t) => {
          const on = t.id === cur;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              title={`${t.label}: ${t.hint}`}
              onClick={() => {
                update(pickTheme(t.id));
                onPick?.();
              }}
              className={`relative flex items-center gap-2.5 rounded-lg border text-left ${compact ? "gap-2 px-1.5 py-1.5" : "px-2.5 py-2"} ${on ? "border-[var(--focus-ring)] bg-[var(--surface-selected)]" : "border-[var(--border-subtle)] hover:bg-hover"}`}
            >
              <Swatch t={t} size={compact ? 34 : 46} />
              <span className={`min-w-0 ${compact ? "flex-1 text-[0.8em] leading-tight" : "flex-1"}`}>
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-medium">{t.label}</span>
                  {t.dynamic && !compact && <span className="tag shrink-0 bg-[var(--badge-neutral-bg)] text-[var(--badge-neutral-text)]">Dinamico</span>}
                </span>
                {!compact && <span className="block truncate text-[0.8em] text-muted">{t.hint}</span>}
                {compact && t.dynamic && <span className="block text-[0.85em] text-muted">Dinamico</span>}
                {!compact && on && <span className="sr-only">(selezionato)</span>}
              </span>
              {on && <Check size={14} aria-hidden className="shrink-0 text-[var(--accent-text)]" />}
            </button>
          );
        })}
      </div>
      {cur === "atmosphere" && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8em] text-muted">
          <span>
            Atmosphere adesso: <strong className="font-medium text-foreground">{atmo ? `${PHASE_LABEL[atmo.phase]}, ${SKY_LABEL[atmo.sky]}` : "…"}</strong>
            {atmo?.estimated && (state.settings.weatherCity ? " (alba e tramonto stimati)" : " · imposta la tua città nel Meteo per alba, tramonto e tempo veri")}
          </span>
          {state.settings.weatherCity && (
            <button type="button" className="inline-flex items-center gap-1 underline-offset-2 hover:underline" onClick={refreshAtmosphere}>
              <RefreshCw size={12} aria-hidden /> Aggiorna condizioni
            </button>
          )}
        </p>
      )}
    </div>
  );
}
