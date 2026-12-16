"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, TvMinimalPlay } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { apiFetch } from "@/lib/apiFetch";
import { connectGoogle, useGoogleStatus } from "@/lib/google-client";
import type { ChannelInfo } from "@/lib/feed-types";
import type { HubState } from "@/lib/types";

const DAY = 24 * 3600 * 1000;

/** Unisce le iscrizioni ai canali già seguiti: niente doppioni, niente canali tolti a mano. */
export function mergeSubscriptions(s: HubState, subs: ChannelInfo[], now: number): { state: HubState; added: number } {
  const have = new Set(s.media.channels.map((c) => c.channelId));
  const hidden = new Set(s.media.ytHidden ?? []);
  const fresh = subs.filter((c) => !have.has(c.channelId) && !hidden.has(c.channelId));
  return {
    added: fresh.length,
    state: {
      ...s,
      media: { ...s.media, channels: [...s.media.channels, ...fresh.map((c) => ({ id: newId(), ...c, sub: true }))] },
      settings: { ...s.settings, ytImportedAt: now },
    },
  };
}

/**
 * Importa le iscrizioni YouTube dell'account Google collegato.
 * La prima volta (e poi una volta al giorno) parte da sola, così i nuovi canali a cui ci si iscrive arrivano nell'hub.
 */
export default function YouTubeImport({ compact = false }: { compact?: boolean }) {
  const { state, update } = useHub();
  const { status, disconnectYoutube } = useGoogleStatus();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const started = useRef(false);
  const current = useRef(state);
  useEffect(() => {
    current.current = state;
  }, [state]);
  const last = state.settings.ytImportedAt ?? 0;

  const run = useCallback(
    async (auto: boolean) => {
      setBusy(true);
      if (!auto) setMsg("");
      try {
        const r = await apiFetch("/api/google/youtube");
        const d = (await r.json()) as ChannelInfo[] | { error?: string };
        if (!r.ok || !Array.isArray(d)) throw new Error((d as { error?: string }).error ?? "Iscrizioni non disponibili");
        const now = Date.now();
        const added = mergeSubscriptions(current.current, d, now).added;
        update((s) => mergeSubscriptions(s, d, now).state);
        if (!auto || added > 0)
          setMsg(added > 0 ? `Aggiunti ${added} canali dalle tue iscrizioni.` : `Già tutto importato (${d.length} iscrizioni).`);
      } catch (e) {
        if (!auto) setMsg((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [update],
  );

  const ready = !!status?.youtube;
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- importazione automatica, una volta al giorno
    if (Date.now() - last > DAY) void run(true);
  }, [ready, last, run]);

  if (!status?.configured) return null;

  const hint = status.youtube ? null : "Collega il tuo account YouTube: i canali a cui sei iscritto arriveranno qui da soli.";

  return (
    <div data-tour="yt-import" className={`flex flex-wrap items-center gap-3 ${compact ? "" : "rounded-xl border border-line p-3"}`}>
      <TvMinimalPlay size={20} className="shrink-0 text-[#ff0033]" aria-hidden />
      <div className="min-w-48 flex-1">
        <div className="font-medium">Iscrizioni del tuo account YouTube</div>
        <div className="text-[0.9em] text-muted" role="status">
          {msg || hint || (last ? `Sincronizzate in automatico ogni giorno${status.youtubeEmail ? ` da ${status.youtubeEmail}` : ""}.` : "Importazione in corso…")}
        </div>
      </div>
      {hint ? (
        <button className="btn btn-primary" onClick={() => connectGoogle(window.location.pathname, "youtube").catch((e: Error) => setMsg(e.message))}>
          Collega YouTube
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <button className="btn flex items-center gap-2" onClick={() => run(false)} disabled={busy}>
            <RefreshCw size={16} className={busy ? "animate-spin" : ""} aria-hidden />
            {busy ? "Importo…" : "Aggiorna dalle iscrizioni"}
          </button>
          <button className="btn" onClick={() => disconnectYoutube()} title="I canali già importati restano">
            Scollega
          </button>
        </div>
      )}
    </div>
  );
}
