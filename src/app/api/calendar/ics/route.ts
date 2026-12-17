import { migrateWork } from "@/lib/work";
import { createClient } from "@supabase/supabase-js";
import { jobAgenda } from "@/lib/job";
import { agenda } from "@/lib/agenda";
import { buildIcs, type IcsEvent } from "@/lib/ics";
import { DEFAULT_STATE } from "@/lib/defaults";
import type { HubState } from "@/lib/types";

/**
 * Calendario in abbonamento per Google Calendar e Apple Calendario.
 * L'indirizzo contiene un token segreto personale; nessun login necessario.
 */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || token.length < 24) return new Response("Calendario non trovato", { status: 404 });

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("hub_calendar", { p_token: token });
  if (error || !data) return new Response("Calendario non trovato", { status: 404 });

  const saved = data as Partial<HubState>;
  const state: HubState = migrateWork({
    ...DEFAULT_STATE,
    ...saved,
    budget: { ...DEFAULT_STATE.budget, ...saved.budget },
    notifications: { ...DEFAULT_STATE.notifications, ...saved.notifications },
    portfolios: { ...DEFAULT_STATE.portfolios, ...saved.portfolios },
    reminders: saved.reminders ?? [],
    work: { ...DEFAULT_STATE.work, ...saved.work },
  } as HubState);
  const now = Date.now();
  // le partite restano solo nell'hub: chi è abbonato a questo indirizzo non deve vederle (quelle già arrivate spariscono al prossimo aggiornamento di Google)
  const items = agenda(state, new Date(now - 60 * 86400000), new Date(now + 400 * 86400000));
  const eur = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
  const events: IcsEvent[] = items.filter((i) => !i.key.startsWith("m:") && !i.holiday && !i.sport).map((i) => ({
    uid: `${i.key.replace(/[^\w:-]/g, "")}@hub-personale`,
    title: `${i.title}${i.amount != null ? ` (${i.sign < 0 ? "−" : i.sign > 0 ? "+" : ""}${eur(i.amount)})` : ""}`,
    start: i.time ? `${i.date}T${i.time}` : i.date,
    end: i.time ? (i.endTime ? `${i.endDate ?? i.date}T${i.endTime}` : null) : i.endDate ?? null,
    allDay: !i.time,
    location: i.location,
    description: [i.note, i.done ? "Fatto" : ""].filter(Boolean).join(" · "),
  }));

  const iso = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/Rome" });
  for (const j of jobAgenda(state.job, iso(now - 60 * 86400000), iso(now + 400 * 86400000), { forSync: true }))
    events.push({ uid: `${j.key.replace(/[^\w:-]/g, "")}@hub-personale`, title: j.title, start: j.time ? `${j.date}T${j.time}` : j.date, end: j.time && j.endTime ? `${j.date}T${j.endTime}` : null, allDay: !j.time, description: j.note, location: j.location });

  return new Response(buildIcs("Hub personale", events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="hub.ics"',
      "Cache-Control": "private, max-age=900",
    },
  });
}
