"use client";

import { useMemo } from "react";
import { useHub } from "@/lib/store";
import { agenda, iso } from "@/lib/agenda";
import { jobAgenda } from "@/lib/job";
import { useMultiJson } from "@/lib/fetcher";
import { useGoogleStatus } from "@/lib/google-client";
import { useICloudStatus } from "@/lib/icloud-client";
import { formatEur } from "@/lib/budget";
import type { IcsEvent } from "@/lib/ics";

export interface CalEvent {
  key: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM o ""
  end: string; // HH:MM o ""
  source: string;
  kind: "attivita" | "nota" | "hub" | "esterno";
  color: string;
  detail?: string;
  refId?: string;
  done?: boolean;
  important?: boolean;
  href?: string;
  googleUid?: string; // evento di Google Calendar (si può eliminare)
  also?: string[]; // altri calendari che hanno lo stesso evento (mostrato una volta sola)
}

const normTitle = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const RANK: Record<CalEvent["kind"], number> = { hub: 0, attivita: 0, nota: 0, esterno: 1 };

/**
 * Lo stesso evento può arrivare da più calendari (festività dell'hub, di Google e di iCloud; compleanni; partite; ferie).
 * Stesso giorno, stessa ora e titolo uguale (o uno che comincia con l'altro: «Immacolata» e «Immacolata Concezione»)
 * → se ne tiene uno, preferendo quello dell'hub, e gli altri calendari finiscono in «also».
 */
export function dedupeEvents(list: CalEvent[]): CalEvent[] {
  const out: (CalEvent & { n: string })[] = [];
  const sorted = [...list].sort((a, b) => RANK[a.kind] - RANK[b.kind]);
  for (const e of sorted) {
    const n = normTitle(e.title);
    const twin = n
      ? out.find((o) => o.date === e.date && (o.time || "") === (e.time || "") && o.key !== e.key && (o.n === n || o.n.startsWith(n + " ") || n.startsWith(o.n + " ")))
      : undefined;
    if (twin) {
      if (twin.source !== e.source && !(twin.also ?? []).includes(e.source)) twin.also = [...(twin.also ?? []), e.source];
      continue;
    }
    out.push({ ...e, n });
  }
  return out.map((x) => {
    const { n, ...e } = x;
    void n;
    return e;
  });
}

export const HUB_COLORS: Record<string, string> = { scadenza: "var(--chart-8)", budget: "var(--chart-2)", cedola: "var(--chart-6)", promemoria: "var(--chart-7)", attivita: "var(--chart-1)", nota: "var(--chart-4)", condiviso: "var(--chart-5)" };
export const FEED_COLORS = ["#257de0", "#00b894", "#ee7fac", "#f2a600"];

const hm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

function toLocal(e: IcsEvent): { date: string; time: string; end: string } {
  if (e.allDay) return { date: e.start.slice(0, 10), time: "", end: "" };
  const s = new Date(e.start);
  const en = e.end ? new Date(e.end) : null;
  return { date: iso(s), time: hm(s), end: en && iso(en) === iso(s) ? hm(en) : "" };
}

/** Tutto ciò che c'è in calendario tra `from` e `to`: hub (scadenze, attività, note) + calendari esterni + Google. */
export function useCalendarEvents(from: Date, to: Date, refresh = 0) {
  const { state, session } = useHub();
  const { status } = useGoogleStatus();
  const icloud = useICloudStatus(!!session);
  const fromIso = iso(from);
  const toIso = iso(to);
  const range = `from=${fromIso}&to=${iso(new Date(to.getTime() + 86400000))}`;

  const entries = useMemo(() => {
    const e = state.calendar.feeds.map((f) => ({ key: f.id, url: `/api/ics?url=${encodeURIComponent(f.url)}&${range}` }));
    if (status?.connected) e.push({ key: "google", url: `/api/google/calendar?${range}` });
    if (icloud?.connected) e.push({ key: "icloud", url: `/api/icloud/calendar?${range}` });
    return e;
  }, [state.calendar.feeds, status?.connected, icloud?.connected, range]);
  const ext = useMultiJson<(IcsEvent & { calendar?: string; color?: string | null; hubKey?: string })[]>(entries, refresh);

  const events = useMemo(() => {
    const tasks = new Map(state.work.tasks.map((t) => [t.id, t]));
    const out: CalEvent[] = agenda(state, new Date(fromIso + "T00:00:00"), new Date(toIso + "T23:59:59")).map((i) => {
      const task = i.key.startsWith("t:") ? tasks.get(i.refId) : undefined;
      if (i.sport)
        return { key: i.key, title: i.title, date: i.date, time: i.time, end: "", source: "Sport", kind: "hub", color: "var(--chart-3)", detail: i.note, refId: i.refId, done: false, important: false, href: "/sport" } satisfies CalEvent;
      if (i.holiday)
        return { key: i.key, title: i.title, date: i.date, time: "", end: "", source: "Festività", kind: "hub", color: "var(--warning)", detail: i.note, refId: "", done: false, important: false, href: "/impostazioni#scadenze" } satisfies CalEvent;
      if (i.key.startsWith("x:"))
        return { key: i.key, title: i.title, date: i.date, time: i.time, end: "", source: "Condiviso con te", kind: "hub", color: HUB_COLORS.condiviso, detail: i.note, refId: i.refId, done: i.done, important: false } satisfies CalEvent;
      const isDeadline = i.key.startsWith("s:") || i.key.startsWith("m:");
      const occ = i.key.startsWith("m:") ? i.key.split(":")[2] : i.date;
      return {
        key: i.key,
        title: `${i.title}${i.amount != null ? ` ${i.sign < 0 ? "−" : "+"}${formatEur(i.amount)}` : ""}${i.day ? ` (${i.day[0]}/${i.day[1]})` : ""}`,
        date: i.date,
        time: i.time,
        end: i.endTime ?? "",
        source: task ? (task.habit ? "Abitudine" : "Attività") : { scadenza: "Scadenza", budget: "Budget", cedola: "Cedola", promemoria: "Promemoria" }[i.source],
        kind: task ? "attivita" : "hub",
        color: task ? HUB_COLORS.attivita : HUB_COLORS[i.source],
        detail: [i.location ? `📍 ${i.location}` : "", i.note].filter(Boolean).join(" · ") || undefined,
        refId: i.refId,
        done: i.done,
        important: task ? task.priority >= 2 : i.source === "scadenza" && !i.discreet,
        href: task ? `/attivita?id=${task.id}` : isDeadline ? `/calendario?evento=${i.refId}&giorno=${occ}` : "/notifiche",
      } satisfies CalEvent;
    });
    for (const j of jobAgenda(state.job, fromIso, toIso))
      if (!(j.key.startsWith("h:") && state.settings.holidays !== false)) out.push({ key: j.key, title: j.title, date: j.date, time: j.time, end: j.endTime ?? "", source: j.key.startsWith("h:") ? "Festività" : state.job.name || "Lavoro", kind: "hub", color: j.color, detail: [j.location ? `📍 ${j.location}` : "", j.note].filter(Boolean).join(" · ") || undefined, refId: j.refId, href: "/lavoro" });
    for (const n of state.work.notes) {
      if (!n.date || n.date < fromIso || n.date > toIso) continue;
      out.push({ key: `n:${n.id}`, title: `${n.icon} ${n.title || "Senza titolo"}`, date: n.date, time: "", end: "", source: "Nota", kind: "nota", color: HUB_COLORS.nota, refId: n.id, href: `/note?id=${n.id}` });
    }
    state.calendar.feeds.forEach((f, idx) => {
      for (const e of ext.results[f.id] ?? []) {
        out.push({ key: `${f.id}:${e.uid}`, title: e.title, ...toLocal(e), source: f.name, kind: "esterno", color: f.color || FEED_COLORS[idx % FEED_COLORS.length], detail: e.location });
      }
    });
    for (const e of ext.results.icloud ?? []) out.push({ key: `i:${e.uid}`, title: e.title, ...toLocal(e), source: e.calendar ?? "iCloud", kind: "esterno", color: e.color ?? "#8e8e93", detail: e.location });
    for (const e of ext.results.google ?? []) {
      // gli eventi che l'hub stesso copia su Google non vanno mostrati due volte
      if (e.hubKey || e.calendar === "Hub personale") continue;
      out.push({ key: `g:${e.uid}`, title: e.title, ...toLocal(e), source: e.calendar ?? "Google", kind: "esterno", color: e.color ?? "#257de0", detail: e.location, googleUid: e.uid });
    }
    // colori scelti su Google per gli eventi che l'hub ci ha copiato: si vedono anche qui
    const hubColors = new Map<string, string>();
    for (const e of ext.results.google ?? []) if (e.hubKey && e.color) hubColors.set(e.hubKey, e.color);
    if (hubColors.size) for (const e of out) if (e.kind !== "esterno" && hubColors.has(e.key)) e.color = hubColors.get(e.key)!;
    return dedupeEvents(out).sort((a, b) => (a.date + (a.time || "00:00")).localeCompare(b.date + (b.time || "00:00")));
  }, [state, ext.results, fromIso, toIso]);

  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);

  return { events, byDay, loading: ext.loading, errors: ext.errors };
}
