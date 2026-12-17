import "server-only";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { userClient, type AuthUser } from "./auth";
import { decrypt, encrypt } from "./crypto";
import { addDays, dayOf, type HealthSource } from "@/lib/health";

/* Salute: collegamenti Whoop (OAuth) e Garmin (chiave personale) e lettura dei loro dati. */

type Provider = "whoop" | "garmin";
interface Sample {
  metric: string;
  day: string;
  k?: string;
  value: number | null;
  at?: string | null;
  meta?: Record<string, unknown> | null;
}

const WHOOP_ID = process.env.WHOOP_CLIENT_ID;
const WHOOP_SECRET = process.env.WHOOP_CLIENT_SECRET;
const WHOOP_AUTH = "https://api.prod.whoop.com/oauth/oauth2/auth";
const WHOOP_TOKEN = "https://api.prod.whoop.com/oauth/oauth2/token";
const WHOOP_API = "https://api.prod.whoop.com/developer";
const WHOOP_SCOPES = "offline read:recovery read:cycles read:sleep read:workout read:body_measurement read:profile";
const GARMIN_API = "https://personal.connectapi.garmin.com";
const GARMIN_TOKEN = "/personalapitoken-service/personal-api/personal-api-key/token";

export const whoopConfigured = () => !!(WHOOP_ID && WHOOP_SECRET && process.env.HUB_SECRET);
export const secretConfigured = () => !!(process.env.HUB_SECRET && process.env.HUB_SECRET.length >= 16);

function anon() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function getLinks(u: AuthUser) {
  const { data, error } = await userClient(u).from("health_links").select("provider, secret_enc, label, synced_at, last_error").eq("user_id", u.id);
  if (error) throw new Error(error.message.includes("health_links") ? "Manca la tabella della sezione Salute: va eseguito supabase/salute.sql" : error.message);
  return (data ?? []) as { provider: Provider; secret_enc: string | null; label: string | null; synced_at: string | null; last_error: string | null }[];
}

export async function unlinkProvider(u: AuthUser, p: Provider, dropData: boolean) {
  await userClient(u).from("health_links").delete().eq("user_id", u.id).eq("provider", p);
  if (dropData) await userClient(u).from("health_samples").delete().eq("user_id", u.id).eq("source", p);
}

async function saveSamples(u: AuthUser, source: HealthSource, rows: Sample[]) {
  if (!rows.length) return 0;
  const seen = new Map<string, Sample>();
  for (const r of rows) if (r.value != null && Number.isFinite(r.value)) seen.set(`${r.metric}|${r.day}|${r.k ?? ""}`, r);
  const list = [...seen.values()].map((r) => ({ user_id: u.id, source, metric: r.metric, day: r.day, k: r.k ?? "", value: r.value, at: r.at ?? null, meta: r.meta ?? null, updated_at: new Date().toISOString() }));
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await userClient(u).from("health_samples").upsert(list.slice(i, i + 500), { onConflict: "user_id,source,metric,day,k" });
    if (error) throw new Error(`Salvataggio dati salute: ${error.message}`);
  }
  return list.length;
}

async function setLink(u: AuthUser, p: Provider, patch: Record<string, unknown>) {
  await userClient(u).from("health_links").update(patch).eq("user_id", u.id).eq("provider", p);
}

/* ─────────────────────────────── Whoop ─────────────────────────────── */

/** Primo passo: prepara lo «state» e restituisce l'indirizzo di Whoop dove dare il permesso. */
export async function whoopStart(u: AuthUser, origin: string) {
  if (!whoopConfigured()) throw new Error("Whoop non è ancora configurato sul server (WHOOP_CLIENT_ID e WHOOP_CLIENT_SECRET)");
  const state = randomBytes(24).toString("hex");
  const { error } = await userClient(u).from("health_links").upsert({ user_id: u.id, provider: "whoop", oauth_state: state, state_expires: new Date(Date.now() + 20 * 60_000).toISOString() }, { onConflict: "user_id,provider" });
  if (error) throw new Error(error.message);
  const qs = new URLSearchParams({ client_id: WHOOP_ID!, redirect_uri: `${origin}/api/salute/whoop/ritorno`, response_type: "code", scope: WHOOP_SCOPES, state });
  return `${WHOOP_AUTH}?${qs}`;
}

interface WhoopToken {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  error?: string;
  error_description?: string;
}

async function whoopTokenRequest(body: Record<string, string>): Promise<WhoopToken> {
  const res = await fetch(WHOOP_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: WHOOP_ID!, client_secret: WHOOP_SECRET!, ...body }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as WhoopToken;
  if (!res.ok || data.error || !data.access_token) throw new Error(`Whoop: ${data.error_description ?? data.error ?? `errore ${res.status}`}`);
  return data;
}

/** Ritorno da Whoop (anche in Safari, senza accesso): salva il collegamento dell'utente indicato dallo «state». */
export async function whoopFinish(code: string, state: string, origin: string) {
  const t = await whoopTokenRequest({ grant_type: "authorization_code", code, redirect_uri: `${origin}/api/salute/whoop/ritorno` });
  if (!t.refresh_token) throw new Error("Whoop non ha dato l'accesso permanente: riprova il collegamento");
  let label: string | null = null;
  try {
    const p = (await fetch(`${WHOOP_API}/v2/user/profile/basic`, { headers: { Authorization: `Bearer ${t.access_token}` } }).then((r) => r.json())) as { first_name?: string; email?: string };
    label = p.first_name || p.email || null;
  } catch {
    /* il nome è solo un'etichetta */
  }
  const { data, error } = await anon().rpc("health_oauth_finish", { p_state: state, p_secret_enc: encrypt(t.refresh_token), p_label: label ?? "Whoop" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Il collegamento è scaduto: torna nell'hub e premi di nuovo «Collega Whoop»");
}

const whoopAccess = new Map<string, { token: string; exp: number }>();

async function whoopToken(u: AuthUser, secretEnc: string): Promise<string> {
  const hit = whoopAccess.get(u.id);
  if (hit && hit.exp > Date.now()) return hit.token;
  // Whoop cambia il token di aggiornamento a ogni uso: va salvato subito quello nuovo
  const t = await whoopTokenRequest({ grant_type: "refresh_token", refresh_token: decrypt(secretEnc), scope: "offline" });
  if (t.refresh_token) await setLink(u, "whoop", { secret_enc: encrypt(t.refresh_token) });
  whoopAccess.set(u.id, { token: t.access_token, exp: Date.now() + (t.expires_in - 120) * 1000 });
  return t.access_token;
}

async function whoopList<T>(token: string, path: string, start: string): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined;
  for (let page = 0; page < 12; page++) {
    const qs = new URLSearchParams({ limit: "25", start });
    if (next) qs.set("nextToken", next);
    const res = await fetch(`${WHOOP_API}${path}?${qs}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
    if (res.status === 401) throw new Error("Whoop ha revocato l'accesso: ricollega Whoop");
    if (!res.ok) throw new Error(`Whoop ${path}: errore ${res.status}`);
    const data = (await res.json()) as { records?: T[]; next_token?: string | null };
    out.push(...(data.records ?? []));
    next = data.next_token ?? undefined;
    if (!next) break;
  }
  return out;
}

interface WCycle { id: number; start: string; end: string | null; timezone_offset?: string; score_state: string; score?: { strain?: number; kilojoule?: number; average_heart_rate?: number; max_heart_rate?: number } }
interface WRecovery { cycle_id: number; created_at: string; score_state: string; score?: { recovery_score?: number; resting_heart_rate?: number; hrv_rmssd_milli?: number; spo2_percentage?: number; skin_temp_celsius?: number } }
interface WSleep {
  id: string; start: string; end: string; nap: boolean; score_state: string;
  score?: {
    stage_summary?: { total_in_bed_time_milli?: number; total_awake_time_milli?: number; total_light_sleep_time_milli?: number; total_slow_wave_sleep_time_milli?: number; total_rem_sleep_time_milli?: number };
    respiratory_rate?: number; sleep_performance_percentage?: number;
  };
}
interface WWorkout { id: string; start: string; end: string; sport_name?: string; score_state: string; score?: { strain?: number; average_heart_rate?: number; max_heart_rate?: number; kilojoule?: number; distance_meter?: number } }

async function syncWhoop(u: AuthUser, secretEnc: string, days: number) {
  const token = await whoopToken(u, secretEnc);
  const start = new Date(Date.now() - days * 86400000).toISOString();
  const [cycles, recoveries, sleeps, workouts] = await Promise.all([
    whoopList<WCycle>(token, "/v2/cycle", start),
    whoopList<WRecovery>(token, "/v2/recovery", start),
    whoopList<WSleep>(token, "/v2/activity/sleep", start),
    whoopList<WWorkout>(token, "/v2/activity/workout", start),
  ]);
  const rows: Sample[] = [];
  const cycleDay = new Map<number, string>();
  for (const c of cycles) {
    const day = dayOf(c.start);
    cycleDay.set(c.id, day);
    if (c.score_state !== "SCORED" || !c.score) continue;
    rows.push({ metric: "strain", day, value: c.score.strain ?? null });
    if (c.score.kilojoule != null) rows.push({ metric: "total_kcal", day, value: c.score.kilojoule / 4.184 });
    rows.push({ metric: "hr_avg", day, value: c.score.average_heart_rate ?? null }, { metric: "hr_max", day, value: c.score.max_heart_rate ?? null });
  }
  for (const r of recoveries) {
    if (r.score_state !== "SCORED" || !r.score) continue;
    const day = dayOf(r.created_at);
    rows.push(
      { metric: "recovery", day, value: r.score.recovery_score ?? null },
      { metric: "resting_hr", day, value: r.score.resting_heart_rate ?? null },
      { metric: "hrv", day, value: r.score.hrv_rmssd_milli ?? null },
      { metric: "spo2", day, value: r.score.spo2_percentage ?? null },
      { metric: "skin_temp", day, value: r.score.skin_temp_celsius ?? null },
    );
  }
  for (const s of sleeps) {
    if (s.nap || s.score_state !== "SCORED" || !s.score?.stage_summary) continue;
    const st = s.score.stage_summary;
    const day = dayOf(s.end);
    const light = (st.total_light_sleep_time_milli ?? 0) / 1000;
    const deep = (st.total_slow_wave_sleep_time_milli ?? 0) / 1000;
    const rem = (st.total_rem_sleep_time_milli ?? 0) / 1000;
    rows.push(
      { metric: "sleep", day, value: light + deep + rem },
      { metric: "sleep_deep", day, value: deep },
      { metric: "sleep_rem", day, value: rem },
      { metric: "sleep_light", day, value: light },
      { metric: "sleep_awake", day, value: (st.total_awake_time_milli ?? 0) / 1000 },
      { metric: "in_bed", day, value: (st.total_in_bed_time_milli ?? 0) / 1000 },
      { metric: "sleep_score", day, value: s.score.sleep_performance_percentage ?? null },
      { metric: "resp_rate", day, value: s.score.respiratory_rate ?? null },
    );
  }
  for (const w of workouts) {
    if (w.score_state !== "SCORED") continue;
    const min = (Date.parse(w.end) - Date.parse(w.start)) / 60000;
    rows.push({ metric: "workout", day: dayOf(w.start), k: w.id, value: Math.round(min), at: w.start, meta: { sport: w.sport_name ?? null, strain: w.score?.strain ?? null, hr: w.score?.average_heart_rate ?? null, kcal: w.score?.kilojoule != null ? Math.round(w.score.kilojoule / 4.184) : null, km: w.score?.distance_meter != null ? Math.round(w.score.distance_meter / 100) / 10 : null } });
  }
  try {
    const b = (await fetch(`${WHOOP_API}/v2/user/measurement/body`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json())) as { weight_kilogram?: number };
    if (b.weight_kilogram) rows.push({ metric: "weight", day: dayOf(new Date()), value: b.weight_kilogram });
  } catch {
    /* facoltativo */
  }
  return saveSamples(u, "whoop", rows);
}

/* ─────────────────────────────── Garmin ─────────────────────────────── */

const garminBearer = new Map<string, { token: string; exp: number }>();

async function garminToken(key: string): Promise<string> {
  const hit = garminBearer.get(key);
  if (hit && hit.exp > Date.now()) return hit.token;
  const res = await fetch(`${GARMIN_API}${GARMIN_TOKEN}`, { method: "POST", headers: { Accept: "*/*", Authorization: `ApiKey ${key}` }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 401 || res.status === 403) throw new Error("Garmin non riconosce la chiave: creane una nuova in Garmin Connect e incollala di nuovo");
  if (res.status === 429) throw new Error("Garmin chiede di aspettare qualche minuto prima di riprovare");
  if (!res.ok) throw new Error(`Garmin: errore ${res.status}`);
  const token = (await res.text()).trim();
  let exp = Date.now() + 3600_000;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { exp?: number };
    if (payload.exp) exp = payload.exp * 1000 - 3600_000;
  } catch {
    /* un'ora per sicurezza */
  }
  garminBearer.set(key, { token, exp });
  return token;
}

async function garminGet<T>(token: string, path: string, params?: Record<string, string>): Promise<T | null> {
  const qs = params ? `?${new URLSearchParams(params)}` : "";
  const res = await fetch(`${GARMIN_API}${path}${qs}`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  if (res.status === 204 || res.status === 404) return null;
  if (res.status === 429) throw new Error("Garmin chiede di aspettare qualche minuto prima di riprovare");
  if (!res.ok) throw new Error(`Garmin ${path.split("/")[1]}: errore ${res.status}`);
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : null;
}

/** Controlla una chiave Garmin appena incollata e la salva cifrata. */
export async function garminLink(u: AuthUser, key: string) {
  const k = key.trim();
  if (k.length < 16 || k.length > 400 || /\s/.test(k)) throw new Error("La chiave non sembra giusta: copiala di nuovo da Garmin Connect");
  const token = await garminToken(k);
  const p = await garminGet<{ displayName?: string; userData?: { fullName?: string } }>(token, "/userprofile-service/userprofile/settings").catch(() => null);
  const { error } = await userClient(u).from("health_links").upsert({ user_id: u.id, provider: "garmin", secret_enc: encrypt(k), label: p?.userData?.fullName || p?.displayName || "Garmin", last_error: null, synced_at: null }, { onConflict: "user_id,provider" });
  if (error) throw new Error(error.message);
}

type J = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const pos = (v: unknown) => { const n = num(v); return n && n > 0 ? n : null; };

async function syncGarmin(u: AuthUser, secretEnc: string, days: number) {
  const token = await garminToken(decrypt(secretEnc));
  const today = dayOf(new Date());
  const from = addDays(today, -Math.min(days, 30));
  const rows: Sample[] = [];

  const sums = await garminGet<{ data?: J[] }>(token, "/usersummary-service/v2/dailysummaries", { startDate: from, endDate: today });
  for (const s of sums?.data ?? []) {
    const day = String(s.calendarDate ?? "").slice(0, 10);
    if (!day || (typeof s.source === "string" && s.source.toLowerCase() !== "garmin")) continue;
    rows.push(
      { metric: "steps", day, value: num(s.totalSteps) },
      { metric: "distance", day, value: num(s.totalDistanceMeters) },
      { metric: "active_kcal", day, value: num(s.activeKilocalories) },
      { metric: "total_kcal", day, value: pos(s.totalKilocalories) },
      { metric: "exercise_min", day, value: s.moderateIntensityMinutes != null || s.vigorousIntensityMinutes != null ? (num(s.moderateIntensityMinutes) ?? 0) + 2 * (num(s.vigorousIntensityMinutes) ?? 0) : null, meta: { note: "minuti di intensità (i vigorosi contano doppio)" } },
      { metric: "floors", day, value: num(s.floorsAscended) },
      { metric: "resting_hr", day, value: pos(s.restingHeartRate) },
      { metric: "hr_min", day, value: pos(s.minHeartRate) },
      { metric: "hr_max", day, value: pos(s.maxHeartRate) },
      { metric: "stress", day, value: pos(s.averageStressLevel) },
      { metric: "body_battery", day, value: num(s.bodyBatteryMostRecentValue), meta: { max: num(s.bodyBatteryHighestValue), min: num(s.bodyBatteryLowestValue), wake: num(s.bodyBatteryAtWakeTime) } },
      { metric: "spo2", day, value: pos(s.averageSpo2 ?? s.averageSpO2) },
      { metric: "resp_rate", day, value: pos(s.avgWakingRespirationValue) },
    );
  }

  const sleeps = await garminGet<J[] | { dailySleepDTOList?: J[] }>(token, "/sleep-service/sleep/dailySleepSummariesByDate", { startDate: addDays(today, -Math.min(days, 30)), endDate: today }).catch(() => null);
  const sleepList = (Array.isArray(sleeps) ? sleeps : sleeps?.dailySleepDTOList ?? []).map((x) => ((x as J).dailySleepDTO as J) ?? x);
  for (const s of sleepList) {
    const day = String(s.calendarDate ?? "").slice(0, 10);
    if (!day) continue;
    const scores = s.sleepScores as J | undefined;
    const overall = scores?.overall as J | undefined;
    rows.push(
      { metric: "sleep", day, value: pos(s.sleepTimeSeconds) },
      { metric: "sleep_deep", day, value: num(s.deepSleepSeconds) },
      { metric: "sleep_rem", day, value: num(s.remSleepSeconds) },
      { metric: "sleep_light", day, value: num(s.lightSleepSeconds) },
      { metric: "sleep_awake", day, value: num(s.awakeSleepSeconds) },
      { metric: "sleep_score", day, value: num(overall?.value) },
    );
  }

  const hrv = await garminGet<{ hrvSummaries?: J[] }>(token, `/hrv-service/hrv/daily/${from}/${today}`).catch(() => null);
  for (const h of hrv?.hrvSummaries ?? []) {
    const day = String(h.calendarDate ?? "").slice(0, 10);
    if (day) rows.push({ metric: "hrv", day, value: pos(h.lastNightAvg), meta: { weekly: num(h.weeklyAvg), status: h.status ?? null } });
  }

  const weights = await garminGet<{ dailyWeightSummaries?: J[] }>(token, `/weight-service/weight/range/${addDays(today, -90)}/${today}`, { includeAll: "true" }).catch(() => null);
  for (const w of weights?.dailyWeightSummaries ?? []) {
    const lw = w.latestWeight as J | undefined;
    const kind = String(lw?.sourceType ?? "").toUpperCase();
    if (!lw || kind === "USER_SETTING" || kind === "CHANGE_LOG") continue;
    const day = String(w.summaryDate ?? lw.calendarDate ?? "").slice(0, 10);
    if (!day) continue;
    rows.push({ metric: "weight", day, value: pos(lw.weight) != null ? (lw.weight as number) / 1000 : null }, { metric: "bmi", day, value: pos(lw.bmi) }, { metric: "body_fat", day, value: pos(lw.bodyFat) });
  }

  const vo2 = await garminGet<J[]>(token, `/metrics-service/metrics/maxmet/daily/${from}/${today}`).catch(() => null);
  for (const v of Array.isArray(vo2) ? vo2 : []) {
    const g = (v.generic as J | undefined) ?? v;
    const day = String(g.calendarDate ?? v.calendarDate ?? "").slice(0, 10);
    if (day) rows.push({ metric: "vo2max", day, value: pos(g.vo2MaxPreciseValue ?? g.vo2MaxValue) });
  }

  const acts = await garminGet<J[]>(token, "/activitylist-service/activities/search/activities", { start: "0", limit: "30", startDate: from }).catch(() => null);
  for (const a of Array.isArray(acts) ? acts : []) {
    const at = String(a.startTimeGMT ?? a.startTimeLocal ?? "");
    if (!at || a.activityId == null) continue;
    const iso = at.includes("T") ? at : `${at.replace(" ", "T")}Z`;
    const type = (a.activityType as J | undefined)?.typeKey;
    rows.push({ metric: "workout", day: String(a.startTimeLocal ?? at).slice(0, 10), k: String(a.activityId), value: num(a.duration) != null ? Math.round((a.duration as number) / 60) : null, at: iso, meta: { sport: a.activityName ?? type ?? null, type: type ?? null, kcal: num(a.calories), km: num(a.distance) != null ? Math.round((a.distance as number) / 100) / 10 : null, hr: num(a.averageHR) } });
  }
  return saveSamples(u, "garmin", rows);
}

/* ─────────────────────────────── Aggiornamento ─────────────────────────────── */

const running = new Map<string, Promise<unknown>>();

/** Legge Whoop e Garmin (se collegati e se l'ultimo aggiornamento è più vecchio di «minAgeMin» minuti). */
export async function syncAll(u: AuthUser, opts: { force?: boolean; days?: number } = {}) {
  const links = (await getLinks(u)).filter((l) => l.secret_enc);
  const out: Record<string, { ok: boolean; saved?: number; error?: string; skipped?: boolean }> = {};
  await Promise.all(
    links.map(async (l) => {
      const fresh = l.synced_at && Date.now() - Date.parse(l.synced_at) < 30 * 60_000;
      if (fresh && !opts.force) return void (out[l.provider] = { ok: true, skipped: true });
      const key = `${u.id}:${l.provider}`;
      if (running.has(key)) return void (out[l.provider] = { ok: true, skipped: true });
      const days = opts.days ?? (l.synced_at ? 4 : 30);
      const job = (l.provider === "whoop" ? syncWhoop(u, l.secret_enc!, days) : syncGarmin(u, l.secret_enc!, days))
        .then(async (saved) => {
          await setLink(u, l.provider, { synced_at: new Date().toISOString(), last_error: null });
          out[l.provider] = { ok: true, saved };
        })
        .catch(async (e: unknown) => {
          const msg = e instanceof Error ? e.message : "Errore imprevisto";
          await setLink(u, l.provider, { last_error: msg.slice(0, 300) });
          out[l.provider] = { ok: false, error: msg };
        })
        .finally(() => running.delete(key));
      running.set(key, job);
      await job;
    }),
  );
  return out;
}
