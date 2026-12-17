"use client";

import { useEffect, useRef } from "react";
import { Bell, Repeat as RepeatIcon, Tag, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { parseIso } from "@/lib/agenda";
import { searchPlaces } from "@/lib/places";
import { REMINDS, REPEATS } from "@/components/notifications/DeadlineForm";
import PeoplePicker from "@/components/people/PeoplePicker";
import PlaceInput from "@/components/places/PlaceInput";
import type { Deadline, Repeat } from "@/lib/types";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { AutoTextarea, DateRow, Empty, Row, Section, SelectRow, ToggleRow } from "@m/ui/kit";
import { actionSheet, confirm } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";

const KINDS: [Deadline["kind"], string][] = [
  ["promemoria", "Evento / promemoria"],
  ["pagamento", "Pagamento"],
  ["incasso", "Incasso"],
];

/** Dettaglio di un evento dell'hub, modificabile come in Calendario. Ogni modifica si salva subito. */
export default function EventDetail({ route }: { route: Route }) {
  const { state, update } = useHub();
  const nav = useNav();
  const id = route.query.evento;
  const day = route.query.giorno ?? null;
  const ev = state.notifications.deadlines.find((d) => d.id === id);
  const geocoded = useRef(false);
  const patch = (p: Partial<Deadline>) => update((s) => ({ ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.map((d) => (d.id === id ? { ...d, ...p } : d)) } }));

  useEffect(() => {
    if (!ev?.location || ev.geo || geocoded.current) return;
    geocoded.current = true;
    searchPlaces(ev.location)
      .then((r) => r[0] && patch({ geo: { lat: r[0].lat, lon: r[0].lon } }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una sola ricerca per evento
  }, [ev?.location, ev?.geo]);

  if (!ev)
    return (
      <Screen title="Evento">
        <Empty title="Evento non trovato" text="È stato eliminato oppure non esiste più." />
      </Screen>
    );

  const remove = (only?: string) => {
    nav.pop();
    setTimeout(
      () =>
        update((s) => {
          const d = s.notifications.deadlines.find((x) => x.id === id);
          if (only) return { ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.map((x) => (x.id === id ? { ...x, skip: [...(x.skip ?? []), only] } : x)) } };
          return { ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.filter((x) => x.id !== id), presetsRemoved: d?.preset ? [...s.notifications.presetsRemoved, d.preset] : s.notifications.presetsRemoved } };
        }),
      450,
    );
  };
  const askRemove = async () => {
    if (ev.repeat !== "no" && day)
      return actionSheet({
        title: "È un evento che si ripete",
        actions: [
          { label: `Elimina solo il ${parseIso(day).toLocaleDateString("it-IT", { day: "numeric", month: "long" })}`, destructive: true, onPress: () => remove(day) },
          { label: "Elimina tutte le ripetizioni", destructive: true, onPress: () => remove() },
        ],
      });
    if (await confirm({ title: "Eliminare l'evento?", message: ev.title, ok: "Elimina", destructive: true })) remove();
  };

  return (
    <Screen title="Evento" right={<button className="font-semibold" onClick={() => nav.pop()}>Fine</button>}>
      <Section>
        <div className="row">
          <AutoTextarea value={ev.title} onChange={(v) => patch({ title: v.replace(/\n/g, " ") })} placeholder="Titolo" minRows={1} className="t-title3" />
        </div>
      </Section>
      <Section footer={!ev.time ? "Senza orario è un evento di tutto il giorno." : undefined}>
        <ToggleRow title="Tutto il giorno" checked={!ev.time} onChange={(v) => patch({ time: v ? "" : "09:00", ...(v ? { endTime: undefined } : {}) })} />
        <DateRow label="Inizio" value={ev.date} onChange={(v) => v && patch({ date: v, ...(ev.endDate && ev.endDate < v ? { endDate: undefined } : {}) })} />
        {ev.time && <DateRow label="Alle" type="time" value={ev.time} onChange={(v) => patch({ time: v })} />}
        <DateRow label="Fine" value={ev.endDate ?? ev.date} onChange={(v) => patch({ endDate: v && v > ev.date ? v : undefined })} />
        {ev.time && <DateRow label="Fino alle" type="time" value={ev.endTime ?? ""} onChange={(v) => patch({ endTime: v || undefined })} clearable />}
      </Section>
      <Section>
        <SelectRow icon={Tag} iconBg="#5856d6" label="Tipo" value={ev.kind} onChange={(v) => patch({ kind: v })} options={KINDS.map(([value, label]) => ({ value, label }))} />
        <SelectRow icon={RepeatIcon} iconBg="#8e8e93" label="Ripeti" value={ev.repeat} onChange={(v) => patch({ repeat: v as Repeat })} options={REPEATS.map(([value, label]) => ({ value, label }))} />
        <SelectRow<string> icon={Bell} iconBg="#ff9500" label="Avviso" value={String(ev.remindDays)} onChange={(v) => patch({ remindDays: Number(v) })} options={REMINDS.map(([value, label]) => ({ value: String(value), label }))} />
      </Section>
      <Section header="Luogo">
        <div className="reused p-3">
          <PlaceInput value={{ location: ev.location ?? "", geo: ev.geo }} onChange={(v) => patch({ location: v.location || undefined, geo: v.geo })} />
        </div>
      </Section>
      <Section header="Note">
        <div className="row">
          <AutoTextarea value={ev.note} onChange={(v) => patch({ note: v })} placeholder="Dettagli, cosa portare, numeri utili…" />
        </div>
      </Section>
      <Section header="Con chi" footer="Lo vedranno nel loro calendario.">
        <div className="reused p-3">
          <PeoplePicker value={ev.people ?? []} onChange={(people) => patch({ people })} />
        </div>
      </Section>
      <Section>
        <Row title="Elimina evento" destructive icon={Trash2} iconBg="#ff3b30" onPress={() => void askRemove()} />
      </Section>
    </Screen>
  );
}
