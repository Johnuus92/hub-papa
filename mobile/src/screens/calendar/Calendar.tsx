"use client";

import { useMemo, useRef, useState } from "react";
import { CalendarRange, List, Plus, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { iso, parseIso } from "@/lib/agenda";
import { todayIso } from "@/lib/work";
import { newId } from "@/lib/defaults";
import { apiFetch } from "@/lib/apiFetch";
import { useGoogleStatus } from "@/lib/google-client";
import { useCalendarEvents, type CalEvent } from "@/components/calendar/useEvents";
import PeoplePicker from "@/components/people/PeoplePicker";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, DateRow, Empty, Row, Section, Segmented, SelectRow, ToggleRow } from "@m/ui/kit";
import { SwipeRow, confirm, toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";
import EventCell from "./EventCell";
import CalendarsSheet from "./CalendarsSheet";

type View = "mese" | "giorno" | "elenco";
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};
const HOUR = 56;

/** Calendario come quello dell'iPhone: mese con i pallini, giorno a ore, oppure elenco dei prossimi giorni. */
export default function Calendar({ route }: { route: Route }) {
  const nav = useNav();
  const today = todayIso();
  const linkDay = route.query.giorno && /^\d{4}-\d{2}-\d{2}$/.test(route.query.giorno) ? route.query.giorno : null;
  const [view, setView] = useState<View>("mese");
  const [anchor, setAnchor] = useState(linkDay ?? today);
  const [selected, setSelected] = useState(linkDay ?? today);
  const [refresh, setRefresh] = useState(0);
  const [adding, setAdding] = useState(false);
  const [calendars, setCalendars] = useState(false);
  const [slide, setSlide] = useState(0);

  const a = parseIso(anchor);
  const first = new Date(a.getFullYear(), a.getMonth(), 1, 12);
  const days = useMemo(() => {
    if (view === "mese") return Array.from({ length: 42 }, (_, i) => addDays(mondayOf(first), i));
    if (view === "giorno") return [parseIso(selected)];
    return Array.from({ length: 45 }, (_, i) => addDays(parseIso(today), i));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dipende da anchor, vista e giorno
  }, [anchor, view, selected, today]);
  const { byDay, loading, errors } = useCalendarEvents(days[0], days[days.length - 1], refresh);
  const { status } = useGoogleStatus();
  const { state } = useHub();

  const shiftMonth = (n: number) => {
    setSlide(n);
    setAnchor(iso(new Date(a.getFullYear(), a.getMonth() + n, 1, 12)));
  };
  const shiftDay = (n: number) => {
    const d = iso(addDays(parseIso(selected), n));
    setSelected(d);
    setAnchor(d);
  };
  const goToday = () => {
    setAnchor(today);
    setSelected(today);
  };

  const title = view === "mese" ? first.toLocaleDateString("it-IT", { month: "long", year: "numeric" }) : view === "giorno" ? parseIso(selected).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }) : "Prossimi giorni";
  const dayEvents = byDay.get(selected) ?? [];
  const errNames = Object.keys(errors).map((k) => (k === "google" ? "Google Calendar" : state.calendar.feeds.find((f) => f.id === k)?.name));

  return (
    <Screen
      title={title.replace(/^./, (c) => c.toUpperCase())}
      large
      right={
        <>
          <BarButton icon={view === "elenco" ? CalendarRange : List} label={view === "elenco" ? "Mese" : "Elenco"} onPress={() => setView(view === "elenco" ? "mese" : "elenco")} />
          <BarButton icon={Plus} label="Nuovo evento" onPress={() => setAdding(true)} />
        </>
      }
      onRefresh={() => setRefresh((r) => r + 1)}
      toolbar={
        <>
          <button className="btn-plain" onClick={goToday}>
            Oggi
          </button>
          <button className="btn-plain" onClick={() => setCalendars(true)}>
            Calendari
          </button>
          <span className="w-10" />
        </>
      }
      header={
        <Segmented
          value={view}
          onChange={(v) => {
            setView(v);
            setAnchor(selected);
          }}
          options={[
            { value: "mese", label: "Mese" },
            { value: "giorno", label: "Giorno" },
            { value: "elenco", label: "Elenco" },
          ]}
        />
      }
    >
      {errNames.length > 0 && <p className="px-4 pb-3 t-foot text-ios-red">Non riesco a leggere: {errNames.join(", ")}</p>}
      {loading && <p className="px-4 pb-2 t-foot text-ios-label2">Aggiorno…</p>}

      {view === "mese" && (
        <>
          <Swipeable onLeft={() => shiftMonth(1)} onRight={() => shiftMonth(-1)}>
            <MonthGrid key={anchor.slice(0, 7)} slide={slide} days={days} month={first.getMonth()} byDay={byDay} selected={selected} today={today} onSelect={setSelected} />
          </Swipeable>
          <div className="mt-3 px-4 pb-2 t-headline first-letter:uppercase">{parseIso(selected).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</div>
          <DayList events={dayEvents} onChanged={() => setRefresh((r) => r + 1)} onAdd={() => setAdding(true)} />
        </>
      )}

      {view === "giorno" && (
        <Swipeable onLeft={() => shiftDay(1)} onRight={() => shiftDay(-1)}>
          <DayTimeline events={dayEvents} isToday={selected === today} />
        </Swipeable>
      )}

      {view === "elenco" && (
        <>
          {days.map((d) => {
            const k = iso(d);
            const list = byDay.get(k) ?? [];
            if (!list.length) return null;
            return (
              <Section key={k} header={<span className={k === today ? "text-ios-red" : ""}>{k === today ? "Oggi · " : ""}{d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</span>}>
                {list.map((e) => (
                  <EventCell key={e.key} e={e} />
                ))}
              </Section>
            );
          })}
          {days.every((d) => !(byDay.get(iso(d)) ?? []).length) && <Empty icon={CalendarRange} title="Niente in programma" text="Nei prossimi 45 giorni il calendario è libero." />}
        </>
      )}

      <NewEventSheet open={adding} onClose={() => setAdding(false)} date={selected} googleOn={!!status?.connected} onCreated={(id, date) => nav.push(`/calendario?evento=${id}&giorno=${date}`)} onGoogle={() => setRefresh((r) => r + 1)} />
      <CalendarsSheet open={calendars} onClose={() => setCalendars(false)} />
    </Screen>
  );
}

/** Scorrere a destra o a sinistra per cambiare mese o giorno. */
function Swipeable({ children, onLeft, onRight }: { children: React.ReactNode; onLeft: () => void; onRight: () => void }) {
  const st = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      onTouchStart={(e) => (st.current = e.touches[0].clientX > 28 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null)}
      onTouchEnd={(e) => {
        const s = st.current;
        st.current = null;
        if (!s) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? onLeft : onRight)();
      }}
    >
      {children}
    </div>
  );
}

function MonthGrid({ days, month, byDay, selected, today, onSelect, slide }: { days: Date[]; month: number; byDay: Map<string, CalEvent[]>; selected: string; today: string; onSelect: (d: string) => void; slide: number }) {
  const weeks = days[35].getMonth() !== month ? 5 : 6;
  return (
    <div className="px-2" style={{ animation: slide ? `${slide > 0 ? "m-in-r" : "m-in-l"} 0.35s var(--ios-ease)` : undefined }}>
      <div className="grid grid-cols-7 pb-1">
        {["L", "M", "M", "G", "V", "S", "D"].map((d, i) => (
          <span key={i} className={`text-center t-cap2 font-semibold ${i > 4 ? "text-ios-label2" : "text-ios-label2"}`}>
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.slice(0, weeks * 7).map((d) => {
          const k = iso(d);
          const evs = byDay.get(k) ?? [];
          const other = d.getMonth() !== month;
          const on = k === selected;
          const isT = k === today;
          return (
            <button key={k} onClick={() => onSelect(k)} className="flex h-[52px] flex-col items-center border-t-[0.5px] border-ios-sep pt-1" aria-pressed={on} aria-label={`${d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}${evs.length ? `, ${evs.length} eventi` : ""}`}>
              <span className={`flex h-[30px] w-[30px] items-center justify-center rounded-full text-[1.06rem] ${on ? (isT ? "bg-ios-red font-semibold text-white" : "bg-ios-label font-semibold text-ios-bg") : isT ? "font-semibold text-ios-red" : other ? "text-ios-label3" : ""}`}>{d.getDate()}</span>
              <span className="mt-0.5 flex h-[6px] gap-[2px]">
                {evs.slice(0, 3).map((e) => (
                  <span key={e.key} className="h-[5px] w-[5px] rounded-full" style={{ background: other ? "var(--ios-label3)" : e.color }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <style>{`@keyframes m-in-r{from{opacity:.2;transform:translateX(40px)}to{opacity:1;transform:none}}@keyframes m-in-l{from{opacity:.2;transform:translateX(-40px)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
}

/** Elenco degli eventi del giorno, con scorrimento per eliminare quelli dell'hub e di Google. */
function DayList({ events, onChanged, onAdd }: { events: CalEvent[]; onChanged: () => void; onAdd: () => void }) {
  const { update } = useHub();
  async function remove(e: CalEvent) {
    if (e.googleUid) {
      if (!(await confirm({ title: "Eliminare da Google Calendar?", message: `«${e.title}» sparirà anche da Google. Non si può annullare.`, ok: "Elimina", destructive: true }))) return;
      const r = await apiFetch("/api/google/calendar/event", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uid: e.googleUid }) });
      toast(r.ok ? "Eliminato" : "Non riesco a eliminarlo", Trash2);
      onChanged();
      return;
    }
    const id = e.href?.match(/evento=([^&]+)/)?.[1];
    if (!id) return;
    if (!(await confirm({ title: "Eliminare l'evento?", message: e.title, ok: "Elimina", destructive: true }))) return;
    update((s) => {
      const d = s.notifications.deadlines.find((x) => x.id === id);
      return { ...s, notifications: { ...s.notifications, deadlines: s.notifications.deadlines.filter((x) => x.id !== id), presetsRemoved: d?.preset ? [...s.notifications.presetsRemoved, d.preset] : s.notifications.presetsRemoved } };
    });
  }
  return (
    <Section>
      {events.map((e) => {
        const can = !!e.googleUid || !!e.href?.startsWith("/calendario?evento=");
        return can ? (
          <SwipeRow key={e.key} right={[{ label: "Elimina", color: "var(--ios-red)", icon: Trash2, onPress: () => void remove(e) }]}>
            <EventCell e={e} />
          </SwipeRow>
        ) : (
          <div key={e.key} className="row-wrap">
            <EventCell e={e} />
          </div>
        );
      })}
      {events.length === 0 && (
        <div className="row-wrap">
          <div className="row text-ios-label2">Niente in programma</div>
        </div>
      )}
      <div className="row-wrap">
        <Row title="Nuovo evento" tint icon={Plus} iconBg="var(--ios-tint)" onPress={onAdd} />
      </div>
    </Section>
  );
}

/** Giorno a ore, come la vista Giorno di Calendario. */
function DayTimeline({ events, isToday }: { events: CalEvent[]; isToday: boolean }) {
  const nav = useNav();
  const allDay = events.filter((e) => !e.time);
  const timed = events.filter((e) => e.time);
  const startH = Math.min(7, ...timed.map((e) => Math.floor(minutes(e.time) / 60)));
  const hours = Array.from({ length: 24 - startH }, (_, i) => startH + i);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const lanes: number[] = [];
  const placed = timed.map((e) => {
    const s = minutes(e.time);
    const en = e.end ? Math.max(minutes(e.end), s + 20) : s + 45;
    let lane = lanes.findIndex((end) => end <= s);
    if (lane < 0) lane = lanes.push(en) - 1;
    else lanes[lane] = en;
    return { e, s, en, lane };
  });
  const n = Math.max(1, lanes.length);
  return (
    <div className="px-2">
      {allDay.length > 0 && (
        <div className="mb-2 flex flex-col gap-1 border-b-[0.5px] border-ios-sep pb-2 pl-14">
          {allDay.map((e) => (
            <button key={e.key} onClick={() => e.href && nav.push(e.href)} className="truncate rounded-md px-2 py-1 text-left t-sub font-medium" style={{ background: `color-mix(in srgb, ${e.color} 18%, transparent)`, color: e.color }}>
              {e.title}
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        {hours.map((h) => (
          <div key={h} className="flex" style={{ height: HOUR }}>
            <span className="-mt-2 w-12 shrink-0 pr-2 text-right t-cap2 tabular-nums text-ios-label2">{String(h).padStart(2, "0")}:00</span>
            <span className="flex-1 border-t-[0.5px] border-ios-sep" />
          </div>
        ))}
        {isToday && nowMin >= startH * 60 && (
          <div className="pointer-events-none absolute left-11 right-0 z-10 flex items-center" style={{ top: ((nowMin - startH * 60) / 60) * HOUR - 4 }}>
            <span className="h-2 w-2 rounded-full bg-ios-red" />
            <span className="h-[1.5px] flex-1 bg-ios-red" />
          </div>
        )}
        <div className="absolute bottom-0 left-12 right-1 top-0">
          {placed.map(({ e, s, en, lane }) => (
            <button
              key={e.key}
              onClick={() => e.href && nav.push(e.href)}
              className="absolute overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-left"
              style={{ top: ((s - startH * 60) / 60) * HOUR + 1, height: Math.max(24, ((en - s) / 60) * HOUR - 2), left: `${(lane / n) * 100}%`, width: `calc(${100 / n}% - 2px)`, background: `color-mix(in srgb, ${e.color} 18%, var(--ios-cell))`, borderColor: e.color }}
            >
              <span className="block truncate t-foot font-semibold">{e.title}</span>
              <span className="block truncate t-cap2 text-ios-label2">
                {e.time}
                {e.end ? `–${e.end}` : ""} {e.detail ?? ""}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Nuovo evento: foglio dal basso come in Calendario («Annulla» e «Aggiungi»). */
function NewEventSheet({ open, onClose, date, googleOn, onCreated, onGoogle }: { open: boolean; onClose: () => void; date: string; googleOn: boolean; onCreated: (id: string, date: string) => void; onGoogle: () => void }) {
  const { update } = useHub();
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(date);
  const [timed, setTimed] = useState(false);
  const [time, setTime] = useState("09:00");
  const [where, setWhere] = useState<"hub" | "google">("hub");
  const [people, setPeople] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(open);
  if (open !== last) {
    setLast(open);
    if (open) {
      setTitle("");
      setDay(date);
      setTimed(false);
      setPeople([]);
    }
  }
  async function add() {
    if (!title.trim()) return;
    const t = timed ? time : "";
    if (where === "google" && googleOn) {
      setBusy(true);
      const r = await apiFetch("/api/google/calendar/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), date: day, time: t }) });
      setBusy(false);
      toast(r.ok ? "Aggiunto a Google Calendar" : "Non riesco ad aggiungerlo");
      onGoogle();
      onClose();
      return;
    }
    const id = newId();
    update((s) => ({ ...s, notifications: { ...s.notifications, deadlines: [...s.notifications.deadlines, { id, title: title.trim(), kind: "promemoria", amount: null, date: day, time: t, repeat: "no", remindDays: 0, note: "", done: [], people }] } }));
    onClose();
    setTimeout(() => onCreated(id, day), 350);
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nuovo evento"
      left={<button onClick={onClose}>Annulla</button>}
      right={
        <button className="font-semibold disabled:opacity-40" disabled={!title.trim() || busy} onClick={() => void add()}>
          Aggiungi
        </button>
      }
    >
      <div className="pt-4">
        <Section>
          <input className="row ios-field" placeholder="Titolo" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus aria-label="Titolo" />
        </Section>
        <Section>
          <DateRow label="Giorno" value={day} onChange={(v) => v && setDay(v)} />
          <ToggleRow title="Tutto il giorno" checked={!timed} onChange={(v) => setTimed(!v)} />
          {timed && <DateRow label="Ora" type="time" value={time} onChange={setTime} />}
        </Section>
        {googleOn && (
          <Section footer={where === "google" ? "Va direttamente su Google Calendar." : "Resta nell'hub: dopo puoi aggiungere luogo, ripetizione e avviso."}>
            <SelectRow
              label="Calendario"
              value={where}
              onChange={setWhere}
              options={[
                { value: "hub", label: "Hub" },
                { value: "google", label: "Google Calendar" },
              ]}
            />
          </Section>
        )}
        {where === "hub" && (
          <Section header="Con chi" footer="Lo vedranno nel loro calendario.">
            <div className="reused p-3">
              <PeoplePicker value={people} onChange={setPeople} />
            </div>
          </Section>
        )}
      </div>
    </Sheet>
  );
}
