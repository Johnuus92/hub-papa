"use client";

import { useHub } from "@/lib/store";

export default function Note() {
  const { state, update } = useHub();
  return (
    <textarea
      className="input min-h-48 w-full resize-y"
      placeholder="Scrivi qui i tuoi appunti. Si salvano da soli."
      value={state.notes}
      onChange={(e) => {
        const notes = e.target.value;
        update((s) => ({ ...s, notes }));
      }}
      aria-label="Appunti"
    />
  );
}
