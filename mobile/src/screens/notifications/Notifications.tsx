"use client";

import { useState } from "react";
import { AlarmClock, CalendarClock, Check, EyeOff, Headphones, Landmark, type LucideIcon, Package, Plus, Repeat, SquarePlay, Trash2, TriangleAlert, Wallet } from "lucide-react";
import { useHub } from "@/lib/store";
import { formatEur } from "@/lib/budget";
import { payOccurrence } from "@/lib/payments";
import { timeAgo } from "@/lib/fetcher";
import { isDue, parseIso, type AgendaItem } from "@/lib/agenda";
import { completeTask } from "@/lib/work";
import { useNotifications } from "@/components/notifications/useNotifications";
import DeadlineForm, { REPEATS } from "@/components/notifications/DeadlineForm";
import CasaFisco from "@/components/notifications/CasaFisco";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, Empty, Row, Section, Segmented } from "@m/ui/kit";
import { SwipeRow, toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";
import { markParcelReceived } from "@/lib/shipments";
import { openExternal } from "@m/system/device";

const ICON: Record<AgendaItem["source"], [LucideIcon, string]> = { scadenza: [CalendarClock, "#ff9500"], budget: [Wallet, "#34c759"], cedola: [Landmark, "#5856d6"], promemoria: [AlarmClock, "#ff3b30"] };

function when(date: string, time: string) {
  const d = parseIso(date);
  const days = Math.round((d.getTime() - parseIso(new Date().toISOString().slice(0, 10)).getTime()) / 86400000);
  const rel = days === 0 ? "oggi" : days === 1 ? "domani" : days === -1 ? "ieri" : days > 0 ? `tra ${days} giorni` : `${-days} giorni fa`;
  return `${d.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}${time ? ` ${time}` : ""} · ${rel}`;
}

/** Centro notifiche: avvisi (scadenze, cedole, pacchi, nuovi video), le mie scadenze, casa e fisco. */
export default function Notifications() {
  const { state, update } = useHub();
  const nav = useNav();
  const { groups, media, parcels } = useNotifications();
  const [tab, setTab] = useState<"avvisi" | "scadenze" | "casa">("avvisi");
  const [form, setForm] = useState<string | null>(null); // "nuova" o id
  const dismiss = (key: string) => update((s) => ({ ...s, notifications: { ...s.notifications, dismissed: [...s.notifications.dismissed, key].slice(-2000) } }));
  const markDone = (it: AgendaItem) => update((s) => {
    if (it.key.startsWith("t:")) return { ...s, work: { ...s.work, tasks: s.work.tasks.map((t) => (t.id === it.refId ? completeTask(t, it.date) : t)) } };
    if (it.key.startsWith("s:") && s.notifications.deadlines.some((d) => d.id === it.refId && d.plan)) return payOccurrence(s, it.refId, it.date);
    if (it.key.startsWith("s:")) return { ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.map((d) => (d.id === it.refId ? { ...d, done: [...d.done, it.date].slice(-200) } : d)) } };
    return { ...s, notifications: { ...s.notifications, dismissed: [...s.notifications.dismissed, it.key].slice(-2000) } };
  });
  const removeDeadline = (id: string) => update((s) => {
    const d = s.notifications.deadlines.find((x) => x.id === id);
    return { ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.filter((x) => x.id !== id), presetsRemoved: d?.preset ? [...s.notifications.presetsRemoved, d.preset] : s.notifications.presetsRemoved } };
  });
  const empty = groups.every((g) => g.items.length === 0) && media.length === 0 && parcels.length === 0;
  const mine = state.notifications.deadlines.filter((d) => !d.preset);
  const editing = mine.find((d) => d.id === form);

  return (
    <Screen title="Notifiche" large right={<BarButton icon={Plus} label="Nuova scadenza" onPress={() => setForm("nuova")} />}
      header={<Segmented value={tab} onChange={setTab} options={[{ value: "avvisi", label: "Avvisi" }, { value: "scadenze", label: `Scadenze${mine.length ? ` (${mine.length})` : ""}` }, { value: "casa", label: "Casa e fisco" }]} />}>
      {tab === "avvisi" && (
        <>
          {empty && <Section><div className="row-wrap"><Empty icon={Check} title="Nessun avviso" text="Scadenze, cedole, pacchi in arrivo e nuovi video e podcast compariranno qui." /></div></Section>}
          {parcels.length > 0 && (
            <Section header="Pacchi">
              {parcels.map((p) => (
                <SwipeRow key={p.nKey} right={[{ label: p.ritiro ? "Ritirato" : "Arrivato", color: "var(--ios-gray)", icon: Check, onPress: () => update(markParcelReceived(p.nKey, p.key)) }]}>
                  <Row icon={Package} iconBg={p.ritiro ? "#a2845e" : "#007aff"} title={<span>{p.merchant || p.title} <span className="ml-1 rounded px-1.5 py-0.5 t-cap2 font-semibold text-white" style={{ background: p.ritiro ? "#a2845e" : "var(--ios-tint)" }}>{p.ritiro ? "DA RITIRARE" : "IN CONSEGNA"}</span></span>}
                    subtitle={[p.label, p.carrier, p.title !== p.merchant ? p.title : ""].filter(Boolean).join(" · ")} chevron
                    onPress={() => (p.trackUrl ? openExternal(p.trackUrl) : nav.push("/spedizioni"))} />
                </SwipeRow>
              ))}
            </Section>
          )}
          {groups.map((g) => g.items.length === 0 ? null : (
            <Section key={g.title} header={<span className={g.title === "Scaduti" ? "text-ios-red" : ""}>{g.title === "Scaduti" && <TriangleAlert size={13} className="mr-1 inline align-[-2px]" />}{g.title}</span>}>
              {g.items.map((it) => {
                const [I, bg] = ICON[it.source];
                const okOnly = it.source === "cedola" || it.source === "budget" || it.holiday || it.sport;
                const row = (
                  <Row icon={I} iconBg={bg} multiline
                    title={<span className={it.done ? "text-ios-label2 line-through" : ""}>{it.title}{it.repeats && <Repeat size={13} className="ml-1 inline text-ios-label2" />}{isDue(it) && !it.done && g.title !== "Scaduti" && <span className="ml-1.5 rounded bg-tint px-1.5 py-0.5 t-cap2 font-semibold text-white">AVVISO</span>}</span>}
                    subtitle={`${when(it.date, it.time)}${it.note ? ` · ${it.note}` : ""}`}
                    value={it.amount != null ? <span className={`font-semibold tabular-nums ${it.sign > 0 ? "text-[#34c759]" : "text-ios-label"}`}>{it.sign < 0 ? "−" : it.sign > 0 ? "+" : ""}{formatEur(it.amount)}</span> : undefined} />
                );
                return it.done ? <div key={it.key} className="row-wrap">{row}</div> : (
                  <SwipeRow key={it.key} right={[{ label: okOnly ? "Ok" : "Fatto", color: okOnly ? "var(--ios-gray)" : "var(--ios-tint)", icon: Check, onPress: () => { markDone(it); toast(okOnly ? "Nascosto" : "Fatto", Check); } }]}>{row}</SwipeRow>
                );
              })}
            </Section>
          ))}
          {media.length > 0 && (
            <Section header="Nuovi video e podcast">
              {media.map((m) => (
                <SwipeRow key={m.key} right={[{ label: "Nascondi", color: "var(--ios-gray)", icon: EyeOff, onPress: () => dismiss(m.key) }]}>
                  <Row icon={m.kind === "video" ? SquarePlay : Headphones} iconBg={m.kind === "video" ? "#ff0000" : "#af52de"} title={m.title} subtitle={`${m.who} · ${timeAgo(m.date)}`} chevron onPress={() => nav.push(m.kind === "video" ? "/video" : "/ascolta")} />
                </SwipeRow>
              ))}
            </Section>
          )}
          {!empty && <p className="px-8 pb-6 text-center t-foot text-ios-label2">Scorri un avviso verso sinistra per segnarlo come fatto.</p>}
        </>
      )}
      {tab === "scadenze" && (
        <Section footer="Le scadenze generali (730, IMU, ISEE…) sono in «Casa e fisco». Scorri a sinistra per eliminare.">
          {mine.map((d) => (
            <SwipeRow key={d.id} right={[{ label: "Elimina", color: "var(--ios-red)", icon: Trash2, onPress: () => removeDeadline(d.id) }]}>
              <Row multiline chevron onPress={() => setForm(d.id)}
                title={<span>{d.title}{d.amount != null && <span className="ml-2 tabular-nums text-ios-label2">{d.kind === "pagamento" ? "−" : d.kind === "incasso" ? "+" : ""}{formatEur(d.amount)}</span>}</span>}
                subtitle={`${REPEATS.find(([v]) => v === d.repeat)?.[1]} dal ${parseIso(d.date).toLocaleDateString("it-IT")}${d.time ? ` alle ${d.time}` : ""} · avviso ${d.remindDays === 0 ? "il giorno stesso" : `${d.remindDays} giorni prima`}`} />
            </SwipeRow>
          ))}
          {!mine.length && <div className="row-wrap"><Empty icon={CalendarClock} title="Nessuna scadenza" text="Tocca + per aggiungere bollette, assicurazioni, rate…" /></div>}
        </Section>
      )}
      {tab === "casa" && <div className="reused px-3 pb-6"><CasaFisco onRemove={removeDeadline} /></div>}

      <Sheet open={!!form} onClose={() => setForm(null)} title={editing ? "Modifica scadenza" : "Nuova scadenza"} left={<button onClick={() => setForm(null)}>Chiudi</button>}>
        {form && <div className="reused px-4 py-4"><DeadlineForm key={form} edit={editing} onDone={() => { setForm(null); toast("Salvata"); }} /></div>}
      </Sheet>
    </Screen>
  );
}
