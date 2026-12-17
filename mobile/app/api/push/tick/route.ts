// Gli avvisi «del giorno» e gli orari degli eventi sono in ora italiana: il server ragiona con quel fuso
process.env.TZ = "Europe/Rome";

import { createClient } from "@supabase/supabase-js";
import { makeVapid, sendPush, type Vapid } from "@m/server/webpush";
import { chatNotes, chessNotes, followed, listNotes, liveNotes, planAgenda, watchList, type ChatRow, type ChessRow, type ItemRow, type LiveEv, type LiveMemo, type Note } from "@m/server/push-plan";
import { clearFeeds, espnToday, leaguesFor, mediaFeeds, readFeed } from "@m/server/push-sources";
import { wants, type PushCat, type PushPrefs } from "@m/system/push-cats";
import type { HubState } from "@/lib/types";

/**
 * Giro delle notifiche push. Lo chiama Supabase (pg_cron + pg_net) ogni minuto, con un segreto che
 * resta nel database: senza quel segreto la funzione push_tick rifiuta e qui non si legge nulla.
 */

export const maxDuration = 60;

interface Sub { endpoint: string; user_id: string; p256dh: string; auth: string; prefs: PushPrefs; fails: number }
interface Tick {
  now: string;
  vapid: { public: string | null; private: string | null; subject: string };
  live: LiveMemo;
  media_at: string | null;
  subs: Sub[];
  states: Record<string, Partial<HubState>>;
  sent: string[];
  names: Record<string, string>;
  chat: ChatRow[];
  chat_max: number;
  chess: ChessRow[];
  items: ItemRow[];
}

const MEDIA_EVERY = 20 * 60 * 1000;
const MAX_PER_USER = 8;

export async function POST(req: Request) {
  const secret = req.headers.get("x-push-secret");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!secret || !url || !key) return Response.json({ error: "non autorizzato" }, { status: 401 });
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("push_tick", { p_secret: secret });
  if (error || !data) return Response.json({ error: "non autorizzato" }, { status: 401 });
  const t = data as Tick;
  const body = (await req.json().catch(() => ({}))) as { test?: string };
  const now = Date.now();
  const state: Record<string, unknown> = { chess_cursor: t.now, list_cursor: t.now, chat_cursor: t.chat_max };

  // chiavi VAPID: si creano la prima volta e restano nel database
  let vapid: Vapid;
  if (t.vapid.public && t.vapid.private) vapid = { public: t.vapid.public, private: t.vapid.private, subject: t.vapid.subject };
  else {
    const k = makeVapid();
    vapid = { ...k, subject: t.vapid.subject };
    state.vapid_public = k.public;
    state.vapid_private = k.private;
  }

  const byUser = new Map<string, Sub[]>();
  for (const s of t.subs) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  const users = [...byUser.keys()];
  const notes = new Map<string, Note[]>();
  const add = (u: string, list: Note[]) => list.length && notes.set(u, [...(notes.get(u) ?? []), ...list]);
  const onFor = (u: string) => (c: PushCat) => (byUser.get(u) ?? []).some((s) => wants(s.prefs, c));

  if (body.test) {
    // «Manda una notifica di prova»: solo a chi l'ha chiesta, subito
    if (byUser.has(body.test)) add(body.test, [{ key: `test:${now}`, cat: "eventi", title: "Notifica di prova", body: "Funziona! Da adesso l'hub ti avvisa anche ad app chiusa.", url: "/impostazioni" }]);
    delete state.chess_cursor;
    delete state.list_cursor;
    delete state.chat_cursor;
  } else {
    // agenda e partite in arrivo
    for (const u of users) {
      const prefs = byUser.get(u)![0].prefs ?? {};
      add(u, planAgenda(t.states[u] ?? {}, prefs, now, onFor(u)));
    }

    // chat, scacchi, lista della spesa (solo le novità dall'ultimo giro)
    for (const [u, list] of chatNotes(t.chat, users, t.names)) add(u, list.filter((n) => onFor(u)(n.cat)));
    for (const [u, list] of chessNotes(t.chess, t.names)) if (byUser.has(u)) add(u, list.filter((n) => onFor(u)(n.cat)));
    for (const [u, list] of listNotes(t.items, t.names)) if (byUser.has(u)) add(u, list.filter((n) => onFor(u)(n.cat)));

    // partite seguite in diretta
    const watchers = users.filter((u) => onFor(u)("live")).map((u) => ({ u, w: watchList(t.states[u] ?? {}) })).filter((x) => x.w.ids.size || x.w.names.size);
    const memo: LiveMemo = {};
    for (const [id, m] of Object.entries(t.live ?? {})) if (now - m.t < 36 * 3600 * 1000) memo[id] = m;
    if (watchers.length) {
      const leagues = leaguesFor([...new Set(watchers.flatMap((x) => x.w.sports))], [...new Set(watchers.flatMap((x) => x.w.leagues))]);
      const evs = (await Promise.all(leagues.map((l) => espnToday(l).catch(() => [] as LiveEv[])))).flat();
      for (const e of evs) {
        const fans = watchers.filter((x) => followed(e, x.w));
        if (!fans.length) continue;
        const prev = t.live?.[e.id];
        for (const { u } of fans) add(u, liveNotes(e, prev, now));
        memo[e.id] = { s: e.state, sc: `${Number(e.home.score) || 0}-${Number(e.away.score) || 0}`, t: now };
      }
    }
    state.live = memo;

    // nuovi video e puntate (ogni 20 minuti)
    const lastMedia = t.media_at ? Date.parse(t.media_at) : 0;
    if (now - lastMedia >= MEDIA_EVERY) {
      state.media_at = new Date(now).toISOString();
      clearFeeds();
      const since = Math.max(now - 3 * 3600 * 1000, lastMedia - 5 * 60 * 1000);
      await Promise.all(
        users.filter((u) => onFor(u)("media")).map(async (u) => {
          const found: Note[] = [];
          await Promise.all(
            mediaFeeds(t.states[u] ?? {}).map(async (f) => {
              for (const i of await readFeed(f.url))
                if (i.date > since && i.id)
                  found.push({ key: `mv:${i.id}`.slice(0, 200), cat: "media", title: f.kind === "video" ? `Nuovo video: ${f.label}` : `Nuova puntata: ${f.label}`, body: i.title.slice(0, 180), url: f.kind === "video" ? "/video" : "/ascolta" });
            }),
          );
          add(u, found.slice(0, 3));
        }),
      );
    }
  }

  // spedizione
  const sentSet = new Set(t.sent);
  const sent: { u: string; k: string }[] = [];
  const ok = new Set<string>();
  const dead = new Set<string>();
  const failed = new Set<string>();
  await Promise.all(
    [...notes].map(async ([u, list]) => {
      const seen = new Set<string>();
      const todo = list.filter((n) => !sentSet.has(`${u}|${n.key}`) && !seen.has(n.key) && seen.add(n.key)).slice(0, MAX_PER_USER);
      for (const n of todo) {
        let delivered = false;
        for (const s of byUser.get(u) ?? []) {
          if (dead.has(s.endpoint) || !wants(s.prefs, n.cat)) continue;
          const r = await sendPush(s, { title: n.title, body: n.body, url: n.url, tag: n.key }, vapid, { urgency: n.cat === "live" || n.cat === "chat" ? "high" : "normal", ttl: n.cat === "live" ? 1800 : 6 * 3600 });
          if (r === "ok") {
            ok.add(s.endpoint);
            delivered = true;
          } else if (r === "dead") dead.add(s.endpoint);
          else failed.add(s.endpoint);
        }
        if (delivered && !n.key.startsWith("test:")) sent.push({ u, k: n.key });
      }
    }),
  );

  for (const e of ok) failed.delete(e);
  const { error: e2 } = await sb.rpc("push_done", { p_secret: secret, p_sent: sent, p_ok: [...ok], p_dead: [...dead], p_failed: [...failed], p_state: state });
  return Response.json({ ok: !e2, sent: sent.length + (body.test ? ok.size : 0), devices: t.subs.length, dead: dead.size, failed: failed.size });
}
