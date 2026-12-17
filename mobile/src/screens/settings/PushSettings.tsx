"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, Share, SquarePlus } from "lucide-react";
import { useHub } from "@/lib/store";
import { Loading, Row, Section, SelectRow, ToggleRow } from "@m/ui/kit";
import { confirm, notice, toast } from "@m/ui/overlays";
import { DEFAULT_HOUR, PUSH_CATS, wants, type PushCat, type PushPrefs } from "@m/system/push-cats";
import { disablePush, enablePush, pushStatus, savePushPrefs, testPush, type PushStatus } from "@m/system/push";

/** Impostazioni › Notifiche: accende le notifiche su questo iPhone e sceglie cosa ricevere. */
export default function PushSettings() {
  const { authStatus } = useHub();
  const [st, setSt] = useState<{ status: PushStatus; endpoint?: string; prefs?: PushPrefs } | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<PushPrefs>({});

  const load = useCallback(async () => {
    const s: { status: PushStatus; endpoint?: string; prefs?: PushPrefs } = await pushStatus().catch(() => ({ status: "non-supportato" as PushStatus }));
    setSt(s);
    if (s.prefs) setPrefs(s.prefs);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- stato letto dal dispositivo
    void load();
  }, [load]);

  if (!st) return <Loading />;

  if (authStatus !== "connesso")
    return (
      <Section footer="Le notifiche arrivano al tuo account: entra con Google o con email e password, poi torna qui.">
        <Row title="Serve l'accesso" subtitle="Le notifiche non funzionano in modalità «solo questo telefono»." multiline />
      </Section>
    );

  if (st.status === "da-home")
    return (
      <>
        <Section header="Prima un passo" footer="Apple manda le notifiche solo alle app aggiunte alla schermata Home (iOS 16.4 o più recente).">
          <Row icon={Share} iconBg="#007aff" title="1. In Safari tocca Condividi" multiline />
          <Row icon={SquarePlus} iconBg="#34c759" title="2. Scegli «Aggiungi alla schermata Home»" multiline />
          <Row icon={BellRing} iconBg="#ff3b30" title="3. Apri l'Hub dall'icona e torna qui" multiline />
        </Section>
      </>
    );

  if (st.status === "non-supportato")
    return (
      <Section footer="Serve un iPhone con iOS 16.4 o più recente. Aggiorna da Impostazioni › Generali › Aggiornamento software.">
        <Row title="Notifiche non disponibili su questo dispositivo" multiline />
      </Section>
    );

  if (st.status === "negato")
    return (
      <Section footer="Hai detto «Non consentire». Per cambiare idea: Impostazioni dell'iPhone › Notifiche › Hub › Consenti notifiche, poi torna qui.">
        <Row title="Notifiche bloccate" multiline />
        <Row title="Ricontrolla" tint onPress={() => void load()} />
      </Section>
    );

  const turnOn = async () => {
    setBusy(true);
    try {
      const endpoint = await enablePush(prefs);
      setSt({ status: "acceso", endpoint, prefs });
      toast("Notifiche attive", BellRing);
    } catch (e) {
      await notice("Notifiche non attivate", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const change = (next: PushPrefs) => {
    setPrefs(next);
    if (st.endpoint) savePushPrefs(st.endpoint, next).catch((e) => toast(`Non salvato: ${(e as Error).message}`));
  };
  const toggle = (c: PushCat, on: boolean) => {
    const off = new Set(prefs.off ?? []);
    if (on) off.delete(c);
    else off.add(c);
    change({ ...prefs, off: [...off] });
  };

  const hours = Array.from({ length: 15 }, (_, i) => i + 6).map((h) => ({ value: String(h), label: `alle ${h}:00` }));

  return (
    <>
      <Section footer={st.status === "acceso" ? "Arrivano anche ad app chiusa, come i messaggi. Si possono spegnere quando vuoi." : "Avvisi di eventi, attività, partite, chat e spesa anche quando l'app è chiusa."}>
        {st.status === "acceso" ? (
          <>
            <Row icon={BellRing} iconBg="#ff3b30" title="Notifiche attive su questo iPhone" />
            <Row
              title="Manda una notifica di prova"
              tint
              onPress={async () => {
                try {
                  await testPush();
                  toast("Inviata: arriva tra pochi secondi");
                } catch (e) {
                  toast((e as Error).message);
                }
              }}
            />
          </>
        ) : (
          <Row icon={BellRing} iconBg="#ff3b30" title={busy ? "Attivazione…" : "Attiva le notifiche"} tint disabled={busy} onPress={() => void turnOn()} />
        )}
      </Section>

      <Section header="Cosa ricevere" footer="Quello che spegni qui resta comunque visibile dentro l'app, in Notifiche.">
        {PUSH_CATS.map((c) => (
          <ToggleRow key={c.id} title={c.label} subtitle={"hint" in c ? c.hint : undefined} checked={wants(prefs, c.id)} onChange={(v) => toggle(c.id, v)} />
        ))}
      </Section>

      <Section header="Avvisi del giorno" footer="Scadenze, festività e promemoria senza un orario preciso arrivano a quest'ora.">
        <SelectRow label="Ricevili" value={String(prefs.hour ?? DEFAULT_HOUR)} options={hours} onChange={(v) => change({ ...prefs, hour: Number(v) })} />
      </Section>

      {st.status === "acceso" && (
        <Section>
          <Row
            title="Spegni le notifiche su questo iPhone"
            destructive
            onPress={async () => {
              if (!(await confirm({ title: "Spegnere le notifiche?", message: "Non arriverà più nessun avviso su questo iPhone. Puoi riaccenderle quando vuoi.", ok: "Spegni", destructive: true }))) return;
              await disablePush(st.endpoint);
              setSt({ status: "spento" });
            }}
          />
        </Section>
      )}
    </>
  );
}
