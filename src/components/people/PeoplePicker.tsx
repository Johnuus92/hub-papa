"use client";

import { Check, UserPlus } from "lucide-react";
import { useProfiles } from "@/lib/people";

/** Scelta delle persone dell'hub da taggare (chip con foto). */
export default function PeoplePicker({ value, onChange, label = "Persone", title }: { value: string[]; onChange: (ids: string[]) => void; label?: string; title?: string }) {
  const { profiles, enabled } = useProfiles();
  // con un titolo il selettore sparisce del tutto quando non c'è nessuno da taggare
  if (title) {
    if (!enabled || profiles.length === 0) return null;
    return (
      <div className="flex flex-col gap-1">
        <span className="text-[0.9em] text-muted">{title}</span>
        <PeoplePicker value={value} onChange={onChange} label={label} />
      </div>
    );
  }
  if (!enabled) return <p className="text-[0.85em] text-muted">Per taggare altre persone serve l&apos;accesso con Google attivo sul sito.</p>;
  if (profiles.length === 0) return <p className="text-[0.85em] text-muted">Gli altri utenti compaiono qui appena accedono all&apos;hub.</p>;
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      {profiles.map((p) => {
        const on = value.includes(p.user_id);
        return (
          <button
            key={p.user_id}
            type="button"
            onClick={() => toggle(p.user_id)}
            aria-pressed={on}
            className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5 text-[0.9em] ${on ? "bg-primary text-primary-fg" : "bg-hover"}`}
          >
            <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-background text-[0.8em] font-semibold text-foreground">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto profilo Google */}
              {p.avatar_url ? <img src={p.avatar_url} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : (p.name || "?")[0].toUpperCase()}
            </span>
            {p.name || "Utente"}
            {on ? <Check size={13} /> : <UserPlus size={13} className="opacity-60" />}
          </button>
        );
      })}
    </div>
  );
}

/** Piccole iniziali delle persone taggate (per le righe di elenco). */
export function PeopleDots({ ids }: { ids?: string[] }) {
  const { profiles } = useProfiles();
  if (!ids?.length) return null;
  return (
    <span className="inline-flex -space-x-1.5" title={ids.map((id) => profiles.find((p) => p.user_id === id)?.name ?? "Utente").join(", ")}>
      {ids.slice(0, 4).map((id) => {
        const p = profiles.find((x) => x.user_id === id);
        return (
          <span key={id} className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-full border-2 border-background bg-accent text-[0.65em] font-bold text-primary-fg">
            {/* eslint-disable-next-line @next/next/no-img-element -- foto profilo Google */}
            {p?.avatar_url ? <img src={p.avatar_url} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : (p?.name || "?")[0].toUpperCase()}
          </span>
        );
      })}
    </span>
  );
}
