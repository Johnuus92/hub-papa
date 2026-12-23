"use client";

import { useEffect, useState } from "react";
import { History, RotateCcw } from "lucide-react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { addMissing, describeAdded } from "@/lib/versions";
import type { HubState } from "@/lib/types";

interface Copy {
  id: number;
  state_at: string;
  reason: string;
}

const when = (s: string) => new Date(s).toLocaleString("it-IT", { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Copie di sicurezza che il database conserva da solo: si guarda cosa manca oggi e lo si rimette. */
export default function Versions() {
  const { session, update, state } = useHub();
  const uid = session?.user.id;
  const [list, setList] = useState<Copy[] | null>(null);
  const [error, setError] = useState(false);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<{ id: number; state: HubState | null } | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!supabase || !uid) return;
    let off = false;
    void supabase
      .from("hub_state_history")
      .select("id,state_at,reason")
      .eq("user_id", uid)
      .order("state_at", { ascending: false })
      .limit(300)
      .then(({ data, error }) => {
        if (off) return;
        setError(!!error);
        setList((data as Copy[] | null) ?? []);
      });
    return () => { off = true; };
  }, [uid]);

  if (!supabase || !uid) return null;

  async function choose(id: number) {
    setMsg("");
    if (open?.id === id) return setOpen(null);
    setOpen({ id, state: null });
    const { data, error } = await supabase!.from("hub_state_history").select("state").eq("id", id).maybeSingle();
    if (error || !data) {
      setOpen(null);
      setMsg("Non riesco ad aprire questa versione: riprova tra poco.");
      return;
    }
    setOpen((o) => (o?.id === id ? { id, state: data.state as HubState } : o));
  }

  const missing = open?.state ? describeAdded(addMissing(open.state, state).added) : "";
  const shown = all ? list : list?.slice(0, 6);

  return (
    <div data-tour="versioni">
      <h3 className="mb-1 flex items-center gap-2 font-semibold"><History size={18} className="text-primary" aria-hidden /> Versioni precedenti</h3>
      <p className="mb-3 text-[0.9em] text-muted">L&apos;hub conserva da solo copie dei tuoi dati: tutte quelle degli ultimi 2 giorni, poi una al giorno per 60 giorni. Scegli una versione per vedere cosa conteneva che oggi non c&apos;è più.</p>
      {error && <p className="text-critical">Non riesco a leggere le copie: controlla la connessione.</p>}
      {!error && list?.length === 0 && <p className="text-muted">Ancora nessuna copia: la prima arriva con le prossime modifiche.</p>}
      <ul className="flex flex-col gap-2">
        {shown?.map((c) => (
          <li key={c.id} className="rounded-lg border border-line">
            <button className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-left" onClick={() => void choose(c.id)} aria-expanded={open?.id === c.id}>
              <span className="first-letter:uppercase">{when(c.state_at)}</span>
              {c.reason === "elementi tolti" && <span className="text-[0.85em] text-muted">prima di un&apos;eliminazione</span>}
            </button>
            {open?.id === c.id && (
              <div className="flex flex-col items-start gap-2 border-t border-line p-3">
                {!open.state ? <p className="text-muted">Controllo…</p> : !missing ? <p>Non manca nulla: tutto ciò che c&apos;era in questa versione c&apos;è anche oggi.</p> : (
                  <>
                    <p>Oggi mancano: <b>{missing}</b>.</p>
                    <p className="text-[0.9em] text-muted">Tornano solo le cose mancanti, anche quelle che avevi eliminato tu. Il resto rimane com&apos;è.</p>
                    <button className="btn btn-primary" onClick={() => {
                      const old = open.state!;
                      update((s) => addMissing(old, s).state);
                      setOpen(null);
                      setMsg(`Recuperati: ${missing}.`);
                    }}><RotateCcw size={16} aria-hidden /> Recupera ciò che manca</button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {!all && (list?.length ?? 0) > 6 && <button className="btn mt-2" onClick={() => setAll(true)}>Mostra tutte ({list!.length})</button>}
      <p role="status" className={msg ? "mt-2" : "sr-only"}>{msg}</p>
    </div>
  );
}
