"use client";

import { useState } from "react";
import { Check, Copy, Link2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { useGoogleStatus } from "@/lib/google-client";
import { useCalendarSync } from "@/components/calendar/GoogleCalendarSync";
import { FEED_COLORS } from "@/components/calendar/useEvents";
import Sheet from "@m/ui/Sheet";
import { Row, Section } from "@m/ui/kit";
import { SwipeRow, confirm, prompt, toast } from "@m/ui/overlays";

/** «Calendari»: Google, abbonamento per Apple Calendario e calendari esterni (iCal). */
export default function CalendarsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, update, cloudEnabled } = useHub();
  const { status } = useGoogleStatus();
  const sync = useCalendarSync();
  const [copied, setCopied] = useState(false);
  const token = state.calendar.token;
  // l'indirizzo dell'abbonamento è quello dell'app web (lo legge Apple Calendario, non l'app)
  const url = token && typeof window !== "undefined" ? `${window.location.origin}/api/calendar/ics?t=${token}` : "";
  const generate = async () => {
    if (token && !(await confirm({ title: "Creare un nuovo indirizzo?", message: "Il vecchio smetterà di funzionare.", ok: "Rigenera" }))) return;
    const t = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
    update((s) => ({ ...s, calendar: { ...s.calendar, token: t } }));
  };
  const addFeed = async () => {
    const u = (await prompt({ title: "Indirizzo del calendario", message: "Incolla l'indirizzo iCal (webcal://… o https://….ics).", placeholder: "webcal://…" }))?.trim();
    if (!u) return;
    const name = (await prompt({ title: "Nome", placeholder: "Es. Famiglia", value: "Calendario" }))?.trim() || "Calendario";
    update((s) => ({ ...s, calendar: { ...s.calendar, feeds: [...s.calendar.feeds, { id: newId(), name, url: u, color: FEED_COLORS[s.calendar.feeds.length % FEED_COLORS.length] }] } }));
  };
  return (
    <Sheet open={open} onClose={onClose} title="Calendari" right={<button className="font-semibold" onClick={onClose}>Fine</button>}>
      <div className="pt-4">
        <Section header="Google Calendar" footer={status?.connected ? "Scadenze, cedole e promemoria dell'hub vengono copiati nel calendario Google «Hub personale», con gli avvisi di Google." : "Si collega dal computer, in Impostazioni › Google: poi gli appuntamenti arrivano anche qui."}>
          <Row title="Stato" value={status?.connected ? "Collegato" : "Non collegato"} />
          {status?.connected && (
            <Row
              title="Sincronizza ora"
              tint
              icon={RefreshCw}
              iconBg="#34c759"
              subtitle={sync.status === "sync" ? "Sincronizzo…" : sync.status === "ok" ? `Ultima: ${sync.message}` : sync.status === "errore" ? sync.message : "In attesa di modifiche"}
              onPress={sync.syncNow}
            />
          )}
        </Section>

        <Section header="Apple Calendario" footer={token ? "Tocca «Aggiungi ad Apple Calendario»: l'iPhone chiede conferma e da lì si aggiorna da solo. È personale: non condividerlo." : undefined}>
          {!cloudEnabled ? (
            <Row title="Disponibile dopo l'accesso con Google" />
          ) : !token ? (
            <Row title="Crea indirizzo calendario" tint icon={Link2} iconBg="#ff3b30" onPress={() => void generate()} />
          ) : (
            <>
              <a href={url.replace(/^https?:/, "webcal:")} className="row row-tap text-tint">
                <span className="row-icon" style={{ background: "#ff3b30" }}>
                  <Plus size={18} />
                </span>
                Aggiungi ad Apple Calendario
              </a>
              <Row
                icon={copied ? Check : Copy}
                iconBg="#8e8e93"
                title={copied ? "Copiato" : "Copia indirizzo"}
                onPress={() => {
                  void navigator.clipboard.writeText(url);
                  setCopied(true);
                  toast("Copiato", Check);
                }}
              />
              <Row icon={RefreshCw} iconBg="#8e8e93" title="Rigenera indirizzo" onPress={() => void generate()} />
            </>
          )}
        </Section>

        <Section header="Altri calendari" footer="Da iCloud (condividi › Calendario pubblico), da Google (indirizzo segreto iCal) o da Outlook. Scorri a sinistra per togliere.">
          {state.calendar.feeds.map((f) => (
            <SwipeRow key={f.id} right={[{ label: "Togli", color: "var(--ios-red)", icon: Trash2, onPress: () => update((s) => ({ ...s, calendar: { ...s.calendar, feeds: s.calendar.feeds.filter((x) => x.id !== f.id) } })) }]}>
              <Row leading={<span className="h-3 w-3 rounded-full" style={{ background: f.color }} />} title={f.name} subtitle={f.url} />
            </SwipeRow>
          ))}
          <div className="row-wrap">
            <Row title="Aggiungi calendario" tint icon={Plus} iconBg="var(--ios-tint)" onPress={() => void addFeed()} />
          </div>
        </Section>
      </div>
    </Sheet>
  );
}
